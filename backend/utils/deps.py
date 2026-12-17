from bson import ObjectId
from bson.errors import InvalidId
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from database import db
from utils.security import decode_token

bearer = HTTPBearer(auto_error=False)


async def get_current_parent(creds: HTTPAuthorizationCredentials = Depends(bearer)):
    if not creds:
        raise HTTPException(status_code=401, detail="Please log in to continue.")

    payload = decode_token(creds.credentials)
    if not payload or payload.get("role") != "parent":
        raise HTTPException(status_code=401, detail="Your session has expired. Please log in again.")

    try:
        parent_id = ObjectId(payload["sub"])
    except (InvalidId, KeyError):
        raise HTTPException(status_code=401, detail="Invalid session. Please log in again.")

    parent = await db.parents.find_one({"_id": parent_id, "is_active": True})
    if not parent:
        raise HTTPException(status_code=401, detail="Account not found. Please log in again.")
    return parent

async def get_current_student(creds: HTTPAuthorizationCredentials = Depends(bearer)):
    if not creds:
        raise HTTPException(status_code=401, detail="Please log in to continue.")

    payload = decode_token(creds.credentials)
    if not payload or payload.get("role") != "student":
        raise HTTPException(status_code=401, detail="Your session has expired. Please log in again.")

    try:
        student_id = ObjectId(payload["sub"])
    except (InvalidId, KeyError):
        raise HTTPException(status_code=401, detail="Invalid session. Please log in again.")

    student = await db.students.find_one({"_id": student_id, "is_active": True})
    if not student:
        raise HTTPException(status_code=401, detail="Account not found. Please log in again.")
    return student