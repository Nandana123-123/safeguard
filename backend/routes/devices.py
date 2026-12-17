import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Literal

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import jwt
from pydantic import BaseModel, Field, field_validator

from config import settings
from database import db
from routes.safety import record_event
from utils.audit import audit
from utils.deps import get_current_parent
from utils.limiter import limiter
from utils.security import decode_token

router = APIRouter(prefix="/api/devices", tags=["Browser Protection"])
bearer = HTTPBearer(auto_error=False)

CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
CODE_MINUTES = 10
DEVICE_DAYS = 90
MAX_DEVICES_PER_CHILD = 5
BAD_CODE = "That code is not correct or has expired. Ask your parent for a new one."


def ok(message: str, data=None):
    return {"success": True, "message": message, "data": data}


def iso_utc(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


def to_object_id(value: str) -> ObjectId:
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        raise HTTPException(status_code=404, detail="Not found.")


def hash_code(code: str) -> str:
    return hmac.new(settings.jwt_secret.encode(), ("pair|" + code).encode(), hashlib.sha256).hexdigest()


def new_code() -> str:
    return "".join(secrets.choice(CODE_CHARS) for _ in range(8))


# ---------- Who is the extension? (a paired browser, allowed to do ONE thing) ----------
async def get_current_device(creds: HTTPAuthorizationCredentials = Depends(bearer)):
    if not creds:
        raise HTTPException(status_code=401, detail="Not connected.")
    payload = decode_token(creds.credentials)
    if not payload or payload.get("role") != "device":
        raise HTTPException(status_code=401, detail="Not connected.")
    try:
        device_id = ObjectId(payload["did"])
        student_id = ObjectId(payload["sub"])
    except (InvalidId, KeyError):
        raise HTTPException(status_code=401, detail="Not connected.")

    device = await db.devices.find_one({"_id": device_id, "student_id": student_id})
    if not device:
        raise HTTPException(status_code=401, detail="This browser was disconnected.")
    student = await db.students.find_one({"_id": student_id, "is_active": True})
    if not student or not student.get("parent_consent"):
        raise HTTPException(status_code=401, detail="Not connected.")
    return device, student


# ---------- Parent: make a pairing code ----------
class PairCodeCreate(BaseModel):
    student_id: str
    child_informed: bool

    @field_validator("child_informed")
    @classmethod
    def must_confirm(cls, v):
        if not v:
            raise ValueError("Please confirm that you have told your child about this protection.")
        return v


@router.post("/pair-code")
@limiter.limit("10/hour")
async def create_pair_code(request: Request, body: PairCodeCreate, parent: dict = Depends(get_current_parent)):
    sid = to_object_id(body.student_id)
    student = await db.students.find_one({"_id": sid, "parent_id": parent["_id"], "is_active": True})
    if not student:
        raise HTTPException(status_code=404, detail="Child not found.")
    if await db.devices.count_documents({"student_id": sid}) >= MAX_DEVICES_PER_CHILD:
        raise HTTPException(status_code=400, detail=f"Up to {MAX_DEVICES_PER_CHILD} browsers can be connected for one child. Remove one first.")

    code = new_code()
    now = datetime.now(timezone.utc)
    await db.device_pairings.update_one(
        {"student_id": sid},
        {"$set": {
            "parent_id": parent["_id"],
            "code_hash": hash_code(code),
            "created_at": now,
            "expires_at": now + timedelta(minutes=CODE_MINUTES),
        }},
        upsert=True,
    )
    await audit("device_pair_code", request, "parent", parent["_id"])
    return ok("Pairing code ready.", {
        "code": code[:4] + "-" + code[4:],
        "expires_in_minutes": CODE_MINUTES,
        "student_name": student["full_name"],
    })


# ---------- Extension: trade the code for a limited device token ----------
class PairBody(BaseModel):
    code: str
    label: str = Field(default="Chrome browser", max_length=40)

    @field_validator("code")
    @classmethod
    def clean_code(cls, v):
        v = re.sub(r"[^A-Za-z0-9]", "", v).upper()
        if len(v) != 8 or any(ch not in CODE_CHARS for ch in v):
            raise ValueError("The pairing code has 8 letters and numbers.")
        return v

    @field_validator("label")
    @classmethod
    def clean_label(cls, v):
        return " ".join(v.split()) or "Chrome browser"


@router.post("/pair")
@limiter.limit("10/minute")
async def pair_device(request: Request, body: PairBody):
    now = datetime.now(timezone.utc)
    pairing = await db.device_pairings.find_one_and_delete(
        {"code_hash": hash_code(body.code), "expires_at": {"$gt": now}}
    )
    if not pairing:
        raise HTTPException(status_code=400, detail=BAD_CODE)

    student = await db.students.find_one({"_id": pairing["student_id"], "is_active": True})
    if not student or not student.get("parent_consent"):
        raise HTTPException(status_code=400, detail=BAD_CODE)

    result = await db.devices.insert_one({
        "student_id": student["_id"],
        "parent_id": student["parent_id"],
        "label": body.label,
        "created_at": now,
        "last_used": None,
    })
    # This token can ONLY send safety events. It cannot read anything.
    token = jwt.encode(
        {"sub": str(student["_id"]), "role": "device", "did": str(result.inserted_id),
         "exp": now + timedelta(days=DEVICE_DAYS)},
        settings.jwt_secret,
        algorithm=settings.jwt_algorithm,
    )
    await audit("device_paired", request, "student", student["_id"])
    return ok("This browser is connected.", {
        "device_token": token,
        "safety_id": student["safety_id"],
        "student_name": student["full_name"],
    })


# ---------- Extension: report a concern (category and level only, never text) ----------
class DeviceEvent(BaseModel):
    category: Literal["emotional", "cyberbullying", "exploitation", "risky_activity"]
    severity: Literal["attention", "urgent"]
    simulation: bool = False


@router.post("/event")
@limiter.limit("30/hour")
async def device_event(request: Request, body: DeviceEvent, ctx=Depends(get_current_device)):
    device, student = ctx
    await db.devices.update_one({"_id": device["_id"]}, {"$set": {"last_used": datetime.now(timezone.utc)}})
    source = "simulation" if body.simulation else "extension"
    await record_event(student, body.category, body.severity, source)
    return ok("Noted.", {"severity": body.severity})


# ---------- Parent: see and remove connected browsers ----------
@router.get("")
async def list_devices(parent: dict = Depends(get_current_parent)):
    names = {s["_id"]: s["full_name"] async for s in
             db.students.find({"parent_id": parent["_id"]}, {"full_name": 1})}
    cursor = db.devices.find({"parent_id": parent["_id"]}).sort("created_at", 1)
    items = [{
        "id": str(d["_id"]),
        "student_name": names.get(d["student_id"], "Your child"),
        "label": d.get("label", "Chrome browser"),
        "created_at": iso_utc(d["created_at"]),
        "last_used": iso_utc(d["last_used"]) if d.get("last_used") else None,
    } async for d in cursor]
    return ok("Browsers loaded.", items)


@router.delete("/{device_id}")
async def remove_device(request: Request, device_id: str, parent: dict = Depends(get_current_parent)):
    result = await db.devices.delete_one({"_id": to_object_id(device_id), "parent_id": parent["_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Browser not found.")
    await audit("device_removed", request, "parent", parent["_id"])
    return ok("Browser disconnected.")