import secrets
from datetime import datetime, timezone
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException, Request
from pymongo.errors import DuplicateKeyError

from database import db
from models.student import StudentCreate
from utils.audit import audit
from utils.deps import get_current_parent

router = APIRouter(prefix="/api/students", tags=["Students"])

# No 0/O or 1/I so IDs are easy to read and type
ID_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
MAX_CHILDREN = 10


def ok(message: str, data=None):
    return {"success": True, "message": message, "data": data}


def new_safety_id() -> str:
    return "SG-" + "".join(secrets.choice(ID_CHARS) for _ in range(6))


def student_public(s: dict) -> dict:
    return {
        "id": str(s["_id"]),
        "full_name": s["full_name"],
        "age": s["age"],
        "safety_id": s["safety_id"],
        "connected": s.get("last_login") is not None,
        "created_at": s["created_at"].isoformat(),
    }


def to_object_id(value: str) -> ObjectId:
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        raise HTTPException(status_code=404, detail="Student not found.")


@router.post("", status_code=201)
async def add_student(request: Request, body: StudentCreate, parent: dict = Depends(get_current_parent)):
    count = await db.students.count_documents({"parent_id": parent["_id"]})
    if count >= MAX_CHILDREN:
        raise HTTPException(status_code=400, detail=f"You can register up to {MAX_CHILDREN} children.")

    now = datetime.now(timezone.utc)
    for _ in range(5):  # retry in the rare case of a duplicate ID
        student = {
            "parent_id": parent["_id"],
            "full_name": body.full_name,
            "age": body.age,
            "safety_id": new_safety_id(),
            "parent_consent": True,
            "consent_at": now,
            "is_active": True,
            "last_login": None,
            "created_at": now,
        }
        try:
            result = await db.students.insert_one(student)
            student["_id"] = result.inserted_id
            await audit("student_added", request, "parent", parent["_id"])
            return ok("Child registered successfully.", student_public(student))
        except DuplicateKeyError:
            continue
    raise HTTPException(status_code=500, detail="Could not create a unique ID. Please try again.")


@router.get("")
async def list_students(parent: dict = Depends(get_current_parent)):
    cursor = db.students.find({"parent_id": parent["_id"]}).sort("created_at", 1)
    students = [student_public(s) async for s in cursor]
    return ok("Students loaded.", students)


@router.get("/{student_id}")
async def get_student(student_id: str, parent: dict = Depends(get_current_parent)):
    student = await db.students.find_one(
        {"_id": to_object_id(student_id), "parent_id": parent["_id"]}
    )
    if not student:
        raise HTTPException(status_code=404, detail="Student not found.")
    return ok("Student loaded.", student_public(student))


@router.delete("/{student_id}")
async def delete_student(request: Request, student_id: str, parent: dict = Depends(get_current_parent)):
    sid = to_object_id(student_id)
    student = await db.students.find_one({"_id": sid, "parent_id": parent["_id"]})
    if not student:
        raise HTTPException(status_code=404, detail="Student not found.")

    # Delete the child's data too (data deletion procedure)
    await db.mood_records.delete_many({"student_id": sid})
    await db.safety_events.delete_many({"student_id": sid})
    await db.notifications.delete_many({"student_id": sid})
    await db.authentication_records.delete_many({"student_id": sid})
    await db.passkeys.delete_many({"owner_role": "student", "owner_id": sid})
    await db.devices.delete_many({"student_id": sid})
    await db.device_pairings.delete_many({"student_id": sid})
    await db.students.delete_one({"_id": sid})
    await audit("student_deleted", request, "parent", parent["_id"])
    return ok("Child profile and related data deleted.")


@router.post("/{student_id}/reset-pin")
async def reset_pin(request: Request, student_id: str, parent: dict = Depends(get_current_parent)):
    """Parent clears a child's PIN. The child then creates a new one on the login page."""
    sid = to_object_id(student_id)
    result = await db.students.update_one(
        {"_id": sid, "parent_id": parent["_id"]},
        {"$set": {"pin_hash": None, "failed_attempts": 0, "locked_until": None}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Student not found.")
    # Face Lock was tied to the old setup, so remove it too. The child can turn it on again.
    await db.passkeys.delete_many({"owner_role": "student", "owner_id": sid})
    await audit("student_pin_reset", request, "parent", parent["_id"])
    return ok("PIN cleared. Your child can create a new PIN on the login page.")