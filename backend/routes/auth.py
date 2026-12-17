from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from pymongo.errors import DuplicateKeyError

from database import db
from models.parent import ParentRegister, ParentLogin
from models.student import StudentActivate, StudentLogin
from services.email_service import EmailError, issue_code
from utils.audit import audit
from utils.deps import get_current_parent
from utils.limiter import limiter
from utils.security import hash_password, verify_password, create_access_token

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def ok(message: str, data=None):
    return {"success": True, "message": message, "data": data}


# ---------------- PARENT ----------------
def parent_public(parent: dict) -> dict:
    """Only the safe fields. Never send the password hash."""
    return {
        "id": str(parent["_id"]),
        "full_name": parent["full_name"],
        "email": parent["email"],
        "role": "parent",
    }


@router.post("/parent/register", status_code=201)
@limiter.limit("10/hour")
async def register_parent(request: Request, body: ParentRegister):
    email = body.email.lower()
    now = datetime.now(timezone.utc)

    existing = await db.parents.find_one({"email": email})
    if existing and existing.get("email_verified", True):
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    fields = {
        "full_name": body.full_name,
        "mobile": body.mobile,
        "password_hash": hash_password(body.password),
        "consent_given": True,
        "consent_at": now,
        "is_active": True,
        "email_verified": False,
    }
    if existing:
        # An earlier sign-up for this email was never verified. Replace it.
        await db.parents.update_one({"_id": existing["_id"]}, {"$set": fields})
        parent_id = existing["_id"]
    else:
        try:
            result = await db.parents.insert_one({**fields, "email": email, "created_at": now})
        except DuplicateKeyError:
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        parent_id = result.inserted_id

    try:
        await issue_code(email, "verify", body.full_name)
    except EmailError:
        await db.parents.delete_one({"_id": parent_id, "email_verified": False})
        raise HTTPException(
            status_code=502,
            detail="We could not send the verification email. Please check the address and try again.",
        )

    await audit("parent_register", request, "parent", parent_id)
    return ok("Almost done! We sent a 6-digit code to your email.", {
        "email_verification_required": True,
        "email": email,
    })


@router.post("/parent/login")
@limiter.limit("10/minute")
async def login_parent(request: Request, body: ParentLogin):
    parent = await db.parents.find_one({"email": body.email.lower()})
    # Same message for "no such email" and "wrong password" (safer)
    if not parent or not verify_password(body.password, parent["password_hash"]):
        await audit("parent_login", request, "parent", parent["_id"] if parent else None, False)
        raise HTTPException(status_code=401, detail="Incorrect email or password.")
    if not parent.get("is_active", True):
        raise HTTPException(status_code=403, detail="This account has been closed.")
    if not parent.get("email_verified", True):
        raise HTTPException(status_code=403, detail="Please verify your email first. We can send you a new code.")

    await audit("parent_login", request, "parent", parent["_id"])
    token = create_access_token(str(parent["_id"]), "parent")
    return ok("Login successful.", {
        "access_token": token,
        "user": parent_public(parent),
    })


@router.post("/logout")
async def logout():
    # The browser deletes its token. We add a token blocklist later if needed.
    return ok("Logged out.")


class CloseAccount(BaseModel):
    password: str = Field(min_length=1, max_length=64)


@router.post("/parent/close-account")
@limiter.limit("5/hour")
async def close_account(request: Request, body: CloseAccount, parent: dict = Depends(get_current_parent)):
    """Deletes the parent and ALL of their children's data. Needs the password."""
    if not verify_password(body.password, parent["password_hash"]):
        await audit("account_close", request, "parent", parent["_id"], False)
        raise HTTPException(status_code=401, detail="Incorrect password.")

    child_ids = [s["_id"] async for s in db.students.find({"parent_id": parent["_id"]}, {"_id": 1})]
    if child_ids:
        for name in ("mood_records", "safety_events", "notifications", "authentication_records"):
            await db[name].delete_many({"student_id": {"$in": child_ids}})
    await db.notifications.delete_many({"parent_id": parent["_id"]})
    await db.trusted_contacts.delete_many({"parent_id": parent["_id"]})
    await db.passkeys.delete_many({"owner_role": "parent", "owner_id": parent["_id"]})
    if child_ids:
        await db.passkeys.delete_many({"owner_role": "student", "owner_id": {"$in": child_ids}})
    await db.email_codes.delete_many({"email": parent["email"]})
    await db.devices.delete_many({"parent_id": parent["_id"]})
    await db.device_pairings.delete_many({"parent_id": parent["_id"]})
    await db.students.delete_many({"parent_id": parent["_id"]})
    await db.parents.delete_one({"_id": parent["_id"]})

    await audit("account_close", request, "parent", parent["_id"])
    return ok("Your account and all related data have been deleted.")


# ---------------- STUDENT ----------------
MAX_FAILS = 5
LOCK_MINUTES = 15
BAD_LOGIN = "Incorrect Safety ID or PIN."


def student_public(s: dict) -> dict:
    return {"id": str(s["_id"]), "full_name": s["full_name"], "age": s["age"], "role": "student"}


async def log_auth(student_id, method: str, success: bool):
    """Sign-in record for each child. Stores no PIN and no secrets."""
    await db.authentication_records.insert_one({
        "student_id": student_id,
        "method": method,
        "success": success,
        "created_at": datetime.now(timezone.utc),
    })


def is_locked(locked_until, now) -> bool:
    if not locked_until:
        return False
    if locked_until.tzinfo is None:  # MongoDB returns dates without a timezone
        locked_until = locked_until.replace(tzinfo=timezone.utc)
    return locked_until > now


@router.post("/student/activate")
@limiter.limit("10/minute")
async def activate_student(request: Request, body: StudentActivate):
    """First time only: the child chooses a PIN."""
    s = await db.students.find_one({"safety_id": body.safety_id, "is_active": True})
    if not s or not s.get("parent_consent"):
        raise HTTPException(status_code=404, detail="We could not find that Safety ID. Please check it with your parent.")
    if s.get("pin_hash"):
        raise HTTPException(status_code=409, detail="This account is already set up. Please log in with your PIN.")

    now = datetime.now(timezone.utc)
    await db.students.update_one(
        {"_id": s["_id"]},
        {"$set": {"pin_hash": hash_password(body.pin), "failed_attempts": 0,
                  "locked_until": None, "last_login": now}},
    )
    await log_auth(s["_id"], "pin_setup", True)
    await audit("student_pin_setup", request, "student", s["_id"])
    token = create_access_token(str(s["_id"]), "student")
    return ok("PIN created. Welcome!", {"access_token": token, "user": student_public(s)})


@router.post("/student/login")
@limiter.limit("10/minute")
async def login_student(request: Request, body: StudentLogin):
    now = datetime.now(timezone.utc)
    s = await db.students.find_one({"safety_id": body.safety_id, "is_active": True})
    if not s:
        raise HTTPException(status_code=401, detail=BAD_LOGIN)
    if not s.get("pin_hash"):
        raise HTTPException(status_code=401, detail="This account is not set up yet. Tap 'First time here?' to create your PIN.")

    # Locked? Refuse even a correct PIN until the time is over
    if is_locked(s.get("locked_until"), now):
        raise HTTPException(status_code=429, detail="Too many wrong tries. Please wait 15 minutes or ask your parent for help.")

    if not verify_password(body.pin, s["pin_hash"]):
        await log_auth(s["_id"], "pin", False)
        await audit("student_login", request, "student", s["_id"], False)
        fails = s.get("failed_attempts", 0) + 1

        if fails >= MAX_FAILS:
            await db.students.update_one(
                {"_id": s["_id"]},
                {"$set": {"failed_attempts": 0,
                          "locked_until": now + timedelta(minutes=LOCK_MINUTES)}},
            )
            raise HTTPException(status_code=429, detail="Too many wrong tries. This account is locked for 15 minutes. Please ask your parent for help.")

        await db.students.update_one({"_id": s["_id"]}, {"$set": {"failed_attempts": fails}})
        raise HTTPException(status_code=401, detail=BAD_LOGIN)

    await db.students.update_one(
        {"_id": s["_id"]},
        {"$set": {"failed_attempts": 0, "locked_until": None, "last_login": now}},
    )
    await log_auth(s["_id"], "pin", True)
    await audit("student_login", request, "student", s["_id"])
    token = create_access_token(str(s["_id"]), "student")
    return ok("Login successful.", {"access_token": token, "user": student_public(s)})