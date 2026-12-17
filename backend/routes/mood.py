from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends

from database import db
from models.mood import MoodCreate
from utils.deps import get_current_student

router = APIRouter(prefix="/api/mood", tags=["Mood"])


def ok(message: str, data=None):
    return {"success": True, "message": message, "data": data}


def iso_utc(dt: datetime) -> str:
    # MongoDB returns dates without a timezone, so mark them as UTC
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


@router.post("", status_code=201)
async def save_mood(body: MoodCreate, student: dict = Depends(get_current_student)):
    now = datetime.now(timezone.utc)
    await db.mood_records.insert_one({
        "student_id": student["_id"],
        "parent_id": student["parent_id"],
        "mood": body.mood,
        "note": body.note,          # private: parents never see this
        "needs_help": body.needs_help,
        "created_at": now,
    })

    if body.needs_help:
        # Minimal alert: no mood, no note
        await db.notifications.insert_one({
            "parent_id": student["parent_id"],
            "student_id": student["_id"],
            "level": "urgent",
            "title": "Your child asked for help",
            "message": student["full_name"] + " used the 'I need help' option. "
                       "Please check in with them gently and in person, as soon as you can.",
            "acknowledged": False,
            "created_at": now,
        })

    return ok("Your feeling has been saved.", {"needs_help": body.needs_help})


@router.post("/checkin-complete")
async def checkin_complete(student: dict = Depends(get_current_student)):
    """Called after a child finishes a check-in. Tells the parent the child has checked in.
    It only does something if there was a recent alert, and it only tells the parent once."""
    now = datetime.now(timezone.utc)
    alert = await db.notifications.find_one(
        {
            "student_id": student["_id"],
            "level": {"$in": ["urgent", "attention"]},
            "acknowledged": False,
            "created_at": {"$gte": now - timedelta(hours=24)},
        },
        sort=[("created_at", -1)],
    )
    if not alert or alert.get("checked_in_at"):
        return ok("Thank you for checking in.", {"followed_up": False})

    await db.notifications.update_one({"_id": alert["_id"]}, {"$set": {"checked_in_at": now}})
    await db.notifications.insert_one({
        "parent_id": student["parent_id"],
        "student_id": student["_id"],
        "level": "info",
        "title": "Your child has checked in",
        "message": student["full_name"] + " has checked in on SAFEGUARD and shared how they are feeling. "
                   "You can still talk with them gently, in person, when it feels right.",
        "acknowledged": False,
        "follow_up": True,
        "created_at": now,
    })
    return ok("Thank you for checking in.", {"followed_up": True})


@router.get("/history")
async def mood_history(student: dict = Depends(get_current_student)):
    cursor = db.mood_records.find({"student_id": student["_id"]}).sort("created_at", -1).limit(14)
    items = [
        {"mood": r["mood"], "note": r.get("note"), "created_at": iso_utc(r["created_at"])}
        async for r in cursor
    ]
    return ok("History loaded.", items)