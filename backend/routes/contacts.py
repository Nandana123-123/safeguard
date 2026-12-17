from datetime import datetime, timezone
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException

from database import db
from models.contact import ContactCreate
from utils.deps import get_current_parent

router = APIRouter(prefix="/api/contacts", tags=["Trusted Contacts"])
MAX_CONTACTS = 10


def ok(message: str, data=None):
    return {"success": True, "message": message, "data": data}


def contact_public(c: dict) -> dict:
    return {
        "id": str(c["_id"]),
        "name": c["name"],
        "relationship": c["relationship"],
        "phone": c["phone"],
        "is_emergency": c.get("is_emergency", False),
    }


@router.post("", status_code=201)
async def add_contact(body: ContactCreate, parent: dict = Depends(get_current_parent)):
    count = await db.trusted_contacts.count_documents({"parent_id": parent["_id"]})
    if count >= MAX_CONTACTS:
        raise HTTPException(status_code=400, detail=f"You can save up to {MAX_CONTACTS} contacts.")

    contact = {
        "parent_id": parent["_id"],
        "name": body.name,
        "relationship": body.relationship,
        "phone": body.phone,
        "is_emergency": body.is_emergency,
        "created_at": datetime.now(timezone.utc),
    }
    result = await db.trusted_contacts.insert_one(contact)
    contact["_id"] = result.inserted_id
    return ok("Contact saved.", contact_public(contact))


@router.get("")
async def list_contacts(parent: dict = Depends(get_current_parent)):
    cursor = db.trusted_contacts.find({"parent_id": parent["_id"]}).sort(
        [("is_emergency", -1), ("created_at", 1)]
    )
    return ok("Contacts loaded.", [contact_public(c) async for c in cursor])


@router.delete("/{contact_id}")
async def delete_contact(contact_id: str, parent: dict = Depends(get_current_parent)):
    try:
        cid = ObjectId(contact_id)
    except (InvalidId, TypeError):
        raise HTTPException(status_code=404, detail="Contact not found.")
    result = await db.trusted_contacts.delete_one({"_id": cid, "parent_id": parent["_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Contact not found.")
    return ok("Contact deleted.")