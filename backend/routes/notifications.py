from datetime import datetime, timezone
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException

from database import db
from utils.deps import get_current_parent

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])

RECOMMENDATIONS = {
    "info": "No action needed. This is just for your information.",
    "attention": "Find a calm moment to check in with your child. Listen without judging.",
    "urgent": (
        "Please talk with your child in person as soon as you can, gently and without blame. "
        "If you think they may be in danger, call 112. For guidance you can call "
        "Child Helpline 1098 or Tele-MANAS 14416."
    ),
}


def ok(message: str, data=None):
    return {"success": True, "message": message, "data": data}


def iso_utc(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


@router.get("")
async def list_notifications(parent: dict = Depends(get_current_parent)):
    docs = [n async for n in db.notifications.find({"parent_id": parent["_id"]})
            .sort("created_at", -1).limit(50)]

    # Look up the children's names in one query
    ids = list({n["student_id"] for n in docs if n.get("student_id")})
    names = {}
    if ids:
        async for s in db.students.find({"_id": {"$in": ids}}, {"full_name": 1}):
            names[s["_id"]] = s["full_name"]

    items = []
    for n in docs:
        level = n.get("level", "info")
        items.append({
            "id": str(n["_id"]),
            "level": level,
            "title": n.get("title", "Notification"),
            "message": n.get("message", ""),
            "recommendation": RECOMMENDATIONS.get(level, RECOMMENDATIONS["info"]),
            "student_name": names.get(n.get("student_id"), "Your child"),
            "acknowledged": n.get("acknowledged", False),
            "created_at": iso_utc(n["created_at"]),
        })
    return ok("Notifications loaded.", items)


@router.post("/{notification_id}/acknowledge")
async def acknowledge(notification_id: str, parent: dict = Depends(get_current_parent)):
    try:
        nid = ObjectId(notification_id)
    except (InvalidId, TypeError):
        raise HTTPException(status_code=404, detail="Notification not found.")

    result = await db.notifications.update_one(
        {"_id": nid, "parent_id": parent["_id"]},
        {"$set": {"acknowledged": True, "acknowledged_at": datetime.now(timezone.utc)}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Notification not found.")
    return ok("Notification acknowledged.")