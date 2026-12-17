import re
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from database import db
from routes.auth import parent_public
from services.email_service import EmailError, check_code, issue_code
from utils.audit import audit
from utils.limiter import limiter
from utils.security import create_access_token, hash_password

router = APIRouter(prefix="/api/auth/parent", tags=["Email"])
BAD_CODE = "That code is not correct or has expired."


def ok(message: str, data=None):
    return {"success": True, "message": message, "data": data}


def _clean_code(v: str) -> str:
    v = v.strip()
    if not re.fullmatch(r"\d{6}", v):
        raise ValueError("The code must be 6 numbers.")
    return v


class EmailOnly(BaseModel):
    email: EmailStr


class VerifyBody(BaseModel):
    email: EmailStr
    code: str

    @field_validator("code")
    @classmethod
    def check_code_format(cls, v):
        return _clean_code(v)


class ResetBody(BaseModel):
    email: EmailStr
    code: str
    new_password: str = Field(min_length=8, max_length=64)
    confirm_password: str

    @field_validator("code")
    @classmethod
    def check_code_format(cls, v):
        return _clean_code(v)

    @field_validator("new_password")
    @classmethod
    def check_password(cls, v):
        if not re.search(r"[A-Za-z]", v) or not re.search(r"\d", v):
            raise ValueError("Password must include both letters and numbers.")
        return v

    @model_validator(mode="after")
    def passwords_match(self):
        if self.new_password != self.confirm_password:
            raise ValueError("The two passwords do not match.")
        return self


@router.post("/verify-email")
@limiter.limit("10/minute")
async def verify_email(request: Request, body: VerifyBody):
    email = body.email.lower()
    parent = await db.parents.find_one({"email": email, "is_active": True})
    if not parent or not await check_code(email, "verify", body.code):
        raise HTTPException(status_code=400, detail=BAD_CODE)

    await db.parents.update_one(
        {"_id": parent["_id"]},
        {"$set": {"email_verified": True, "email_verified_at": datetime.now(timezone.utc)}},
    )
    await audit("email_verified", request, "parent", parent["_id"])
    token = create_access_token(str(parent["_id"]), "parent")
    return ok("Email verified. Welcome!", {"access_token": token, "user": parent_public(parent)})


@router.post("/resend-code")
@limiter.limit("5/hour")
async def resend_code(request: Request, body: EmailOnly):
    email = body.email.lower()
    parent = await db.parents.find_one({"email": email, "is_active": True})
    if parent and not parent.get("email_verified", True):
        try:
            await issue_code(email, "verify", parent["full_name"])
        except EmailError:
            pass  # the server log already has the reason
    # Same answer every time, so nobody can test which emails exist
    return ok("If this email is waiting for verification, we sent a new code.")


@router.post("/forgot-password")
@limiter.limit("10/hour")
async def forgot_password(request: Request, body: EmailOnly):
    email = body.email.lower()
    parent = await db.parents.find_one({"email": email, "is_active": True})
    if parent:
        try:
            await issue_code(email, "reset", parent["full_name"])
            await audit("password_reset_requested", request, "parent", parent["_id"])
        except EmailError:
            pass
    # Same answer every time, so nobody can test which emails exist
    return ok("If that email is registered, we sent a 6-digit code to it.")


@router.post("/reset-password")
@limiter.limit("10/hour")
async def reset_password(request: Request, body: ResetBody):
    email = body.email.lower()
    parent = await db.parents.find_one({"email": email, "is_active": True})
    if not parent or not await check_code(email, "reset", body.code):
        await audit("password_reset", request, "parent", parent["_id"] if parent else None, False)
        raise HTTPException(status_code=400, detail=BAD_CODE)

    await db.parents.update_one(
        {"_id": parent["_id"]},
        {"$set": {
            "password_hash": hash_password(body.new_password),
            "email_verified": True,  # they proved they own this email
            "password_changed_at": datetime.now(timezone.utc),
        }},
    )
    await audit("password_reset", request, "parent", parent["_id"])
    return ok("Your password was changed. Please log in with your new password.")