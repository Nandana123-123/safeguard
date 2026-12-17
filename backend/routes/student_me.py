from fastapi import APIRouter, Depends

from database import db
from utils.deps import get_current_student

router = APIRouter(prefix="/api/student", tags=["Student Portal"])


def ok(message: str, data=None):
    return {"success": True, "message": message, "data": data}


@router.get("/me")
async def me(student: dict = Depends(get_current_student)):
    return ok("Profile loaded.", {
        "id": str(student["_id"]), "full_name": student["full_name"], "age": student["age"],
    })


@router.get("/contacts")
async def my_contacts(student: dict = Depends(get_current_student)):
    """The trusted adults the parent chose. Only name, relationship and phone."""
    cursor = db.trusted_contacts.find({"parent_id": student["parent_id"]}).sort(
        [("is_emergency", -1), ("created_at", 1)])
    items = [{"name": c["name"], "relationship": c["relationship"], "phone": c["phone"]}
             async for c in cursor]
    return ok("Contacts loaded.", items)