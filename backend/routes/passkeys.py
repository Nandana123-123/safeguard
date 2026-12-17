import base64
import json
from datetime import datetime, timedelta, timezone

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, field_validator
from pymongo.errors import DuplicateKeyError
from webauthn import (
    base64url_to_bytes,
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers.structs import (
    AuthenticatorAttachment,
    AuthenticatorSelectionCriteria,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from config import settings
from database import db
from routes.auth import log_auth, parent_public, student_public
from utils.audit import audit
from utils.limiter import limiter
from utils.security import create_access_token, decode_token

router = APIRouter(prefix="/api/passkeys", tags=["Face Lock"])
bearer = HTTPBearer(auto_error=False)

MAX_PASSKEYS = 5
CHALLENGE_MINUTES = 5
EXPIRED = "This request expired. Please try again."
GENERIC_FAIL = "Face Lock did not work. Please try again, or use your password or PIN."
NOT_SETUP = "Face Lock is not set up for this Safety ID yet. Please log in with your PIN."


def ok(message: str, data=None):
    return {"success": True, "message": message, "data": data}


def b64e(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def origins() -> list:
    return [o.strip() for o in settings.webauthn_origins.split(",") if o.strip()]


def iso_utc(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


# ---------- Who is calling? (a parent or a student who is logged in) ----------
async def current_actor(creds: HTTPAuthorizationCredentials = Depends(bearer)):
    if not creds:
        raise HTTPException(status_code=401, detail="Please log in to continue.")
    payload = decode_token(creds.credentials)
    if not payload or payload.get("role") not in ("parent", "student"):
        raise HTTPException(status_code=401, detail="Your session has expired. Please log in again.")
    try:
        oid = ObjectId(payload["sub"])
    except (InvalidId, KeyError):
        raise HTTPException(status_code=401, detail="Invalid session. Please log in again.")
    role = payload["role"]
    collection = db.parents if role == "parent" else db.students
    doc = await collection.find_one({"_id": oid, "is_active": True})
    if not doc:
        raise HTTPException(status_code=401, detail="Account not found. Please log in again.")
    return role, doc


# ---------- One-time challenges (stop replay attacks) ----------
async def save_challenge(challenge: bytes, purpose: str, role=None, owner_id=None, safety_id=None) -> str:
    result = await db.webauthn_challenges.insert_one({
        "challenge": b64e(challenge),
        "purpose": purpose,
        "role": role,
        "owner_id": owner_id,
        "safety_id": safety_id,
        "created_at": datetime.now(timezone.utc),
    })
    return str(result.inserted_id)


async def take_challenge(challenge_id: str, purpose: str) -> dict:
    try:
        oid = ObjectId(challenge_id)
    except (InvalidId, TypeError):
        raise HTTPException(status_code=400, detail=EXPIRED)
    doc = await db.webauthn_challenges.find_one_and_delete({"_id": oid, "purpose": purpose})
    if not doc:
        raise HTTPException(status_code=400, detail=EXPIRED)
    created = doc["created_at"]
    if created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    if datetime.now(timezone.utc) - created > timedelta(minutes=CHALLENGE_MINUTES):
        raise HTTPException(status_code=400, detail=EXPIRED)
    return doc


def verify_login(credential: dict, ch: dict, pk: dict):
    return verify_authentication_response(
        credential=credential,
        expected_challenge=base64url_to_bytes(ch["challenge"]),
        expected_rp_id=settings.webauthn_rp_id,
        expected_origin=origins(),
        credential_public_key=base64url_to_bytes(pk["public_key"]),
        credential_current_sign_count=pk["sign_count"],
        require_user_verification=True,
    )


# ---------- Request bodies ----------
class RegisterVerify(BaseModel):
    challenge_id: str = Field(max_length=40)
    credential: dict
    device_name: str = Field(default="This device", max_length=40)

    @field_validator("device_name")
    @classmethod
    def clean_name(cls, v):
        v = " ".join(v.split())
        return v or "This device"


class ParentLoginVerify(BaseModel):
    challenge_id: str = Field(max_length=40)
    credential: dict


class StudentOptions(BaseModel):
    safety_id: str

    @field_validator("safety_id")
    @classmethod
    def check_id(cls, v):
        import re
        v = v.strip().upper()
        if not re.fullmatch(r"SG-[A-Z0-9]{6}", v):
            raise ValueError("Please enter a valid Safety ID, like SG-K7M2QX.")
        return v


class StudentLoginVerify(StudentOptions):
    challenge_id: str = Field(max_length=40)
    credential: dict


# ---------- Set up Face Lock (must already be logged in) ----------
@router.post("/register/options")
@limiter.limit("20/hour")
async def register_options(request: Request, actor=Depends(current_actor)):
    role, doc = actor
    mine = [p async for p in db.passkeys.find({"owner_role": role, "owner_id": doc["_id"]})]
    if len(mine) >= MAX_PASSKEYS:
        raise HTTPException(status_code=400, detail=f"You can set up Face Lock on up to {MAX_PASSKEYS} devices. Remove one first.")

    user_name = doc["email"] if role == "parent" else doc["safety_id"]
    options = generate_registration_options(
        rp_id=settings.webauthn_rp_id,
        rp_name=settings.webauthn_rp_name,
        user_id=(role + ":" + str(doc["_id"])).encode(),
        user_name=user_name,
        user_display_name=doc["full_name"],
        exclude_credentials=[PublicKeyCredentialDescriptor(id=base64url_to_bytes(p["credential_id"])) for p in mine],
        authenticator_selection=AuthenticatorSelectionCriteria(
            authenticator_attachment=AuthenticatorAttachment.PLATFORM,  # the device's own face/fingerprint
            resident_key=ResidentKeyRequirement.PREFERRED,
            user_verification=UserVerificationRequirement.REQUIRED,
        ),
    )
    cid = await save_challenge(options.challenge, "register", role, doc["_id"])
    return ok("Ready.", {"challenge_id": cid, "options": json.loads(options_to_json(options))})


@router.post("/register/verify", status_code=201)
@limiter.limit("20/hour")
async def register_verify(request: Request, body: RegisterVerify, actor=Depends(current_actor)):
    role, doc = actor
    ch = await take_challenge(body.challenge_id, "register")
    if ch.get("role") != role or ch.get("owner_id") != doc["_id"]:
        raise HTTPException(status_code=400, detail=EXPIRED)
    try:
        verified = verify_registration_response(
            credential=body.credential,
            expected_challenge=base64url_to_bytes(ch["challenge"]),
            expected_rp_id=settings.webauthn_rp_id,
            expected_origin=origins(),
            require_user_verification=True,
        )
    except Exception:
        raise HTTPException(status_code=400, detail="We could not set up Face Lock. Please try again.")

    try:
        await db.passkeys.insert_one({
            "owner_role": role,
            "owner_id": doc["_id"],
            "credential_id": b64e(verified.credential_id),
            "public_key": b64e(verified.credential_public_key),  # a public key, not a face
            "sign_count": verified.sign_count,
            "device_name": body.device_name,
            "created_at": datetime.now(timezone.utc),
            "last_used": None,
        })
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="Face Lock is already set up on this device.")

    await audit("passkey_added", request, role, doc["_id"])
    return ok("Face Lock is on for this device.")


# ---------- Parent login with Face Lock ----------
@router.post("/login/parent/options")
@limiter.limit("10/minute")
async def login_parent_options(request: Request):
    options = generate_authentication_options(
        rp_id=settings.webauthn_rp_id,
        user_verification=UserVerificationRequirement.REQUIRED,
    )
    cid = await save_challenge(options.challenge, "login_parent")
    return ok("Ready.", {"challenge_id": cid, "options": json.loads(options_to_json(options))})


@router.post("/login/parent/verify")
@limiter.limit("10/minute")
async def login_parent_verify(request: Request, body: ParentLoginVerify):
    ch = await take_challenge(body.challenge_id, "login_parent")
    cred_id = str(body.credential.get("id", ""))
    pk = await db.passkeys.find_one({"credential_id": cred_id, "owner_role": "parent"})
    parent = await db.parents.find_one({"_id": pk["owner_id"], "is_active": True}) if pk else None
    if not pk or not parent:
        await audit("parent_face_login", request, "parent", None, False)
        raise HTTPException(status_code=401, detail=GENERIC_FAIL)
    try:
        verified = verify_login(body.credential, ch, pk)
    except Exception:
        await audit("parent_face_login", request, "parent", parent["_id"], False)
        raise HTTPException(status_code=401, detail=GENERIC_FAIL)

    await db.passkeys.update_one(
        {"_id": pk["_id"]},
        {"$set": {"sign_count": verified.new_sign_count, "last_used": datetime.now(timezone.utc)}},
    )
    await audit("parent_face_login", request, "parent", parent["_id"])
    token = create_access_token(str(parent["_id"]), "parent")
    return ok("Login successful.", {"access_token": token, "user": parent_public(parent)})


# ---------- Student login with Face Lock (Safety ID first) ----------
@router.post("/login/student/options")
@limiter.limit("10/minute")
async def login_student_options(request: Request, body: StudentOptions):
    s = await db.students.find_one({"safety_id": body.safety_id, "is_active": True})
    keys = []
    if s and s.get("parent_consent") and s.get("pin_hash"):
        keys = [p async for p in db.passkeys.find({"owner_role": "student", "owner_id": s["_id"]})]
    if not keys:
        raise HTTPException(status_code=400, detail=NOT_SETUP)

    options = generate_authentication_options(
        rp_id=settings.webauthn_rp_id,
        allow_credentials=[PublicKeyCredentialDescriptor(id=base64url_to_bytes(k["credential_id"])) for k in keys],
        user_verification=UserVerificationRequirement.REQUIRED,
    )
    cid = await save_challenge(options.challenge, "login_student", "student", s["_id"], body.safety_id)
    return ok("Ready.", {"challenge_id": cid, "options": json.loads(options_to_json(options))})


@router.post("/login/student/verify")
@limiter.limit("10/minute")
async def login_student_verify(request: Request, body: StudentLoginVerify):
    ch = await take_challenge(body.challenge_id, "login_student")
    if ch.get("safety_id") != body.safety_id:
        raise HTTPException(status_code=401, detail=GENERIC_FAIL)
    s = await db.students.find_one({"safety_id": body.safety_id, "is_active": True})
    cred_id = str(body.credential.get("id", ""))
    pk = await db.passkeys.find_one({"credential_id": cred_id, "owner_role": "student", "owner_id": s["_id"]}) if s else None
    if not s or not pk or not s.get("parent_consent"):
        raise HTTPException(status_code=401, detail=GENERIC_FAIL)
    try:
        verified = verify_login(body.credential, ch, pk)
    except Exception:
        await log_auth(s["_id"], "passkey", False)
        await audit("student_face_login", request, "student", s["_id"], False)
        raise HTTPException(status_code=401, detail=GENERIC_FAIL)

    now = datetime.now(timezone.utc)
    await db.passkeys.update_one({"_id": pk["_id"]}, {"$set": {"sign_count": verified.new_sign_count, "last_used": now}})
    await db.students.update_one({"_id": s["_id"]}, {"$set": {"last_login": now}})
    await log_auth(s["_id"], "passkey", True)
    await audit("student_face_login", request, "student", s["_id"])
    token = create_access_token(str(s["_id"]), "student")
    return ok("Login successful.", {"access_token": token, "user": student_public(s)})


# ---------- See and remove my devices ----------
@router.get("")
async def list_passkeys(actor=Depends(current_actor)):
    role, doc = actor
    cursor = db.passkeys.find({"owner_role": role, "owner_id": doc["_id"]}).sort("created_at", 1)
    items = [{
        "id": str(p["_id"]),
        "device_name": p.get("device_name", "This device"),
        "created_at": iso_utc(p["created_at"]),
        "last_used": iso_utc(p["last_used"]) if p.get("last_used") else None,
    } async for p in cursor]
    return ok("Devices loaded.", items)


@router.delete("/{passkey_id}")
async def delete_passkey(request: Request, passkey_id: str, actor=Depends(current_actor)):
    role, doc = actor
    try:
        pid = ObjectId(passkey_id)
    except (InvalidId, TypeError):
        raise HTTPException(status_code=404, detail="Device not found.")
    result = await db.passkeys.delete_one({"_id": pid, "owner_role": role, "owner_id": doc["_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Device not found.")
    await audit("passkey_removed", request, role, doc["_id"])
    return ok("Face Lock removed from that device.")