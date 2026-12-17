from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends

from database import db
from utils.deps import get_current_parent

router = APIRouter(prefix="/api/insights", tags=["Insights"])

MOODS = ["happy", "excited", "confused", "worried", "sad", "angry", "lonely"]
HEAVY = {"sad", "worried", "lonely", "angry"}


def ok(message: str, data=None):
    return {"success": True, "message": message, "data": data}


def summary_sentence(total: int, heavy: int, help_requests: int) -> str:
    if total == 0:
        return "No check-ins this week."
    if help_requests > 0:
        return "Your child asked for help this week. Please check in with them gently and in person."
    if heavy * 2 >= total:
        return "Several check-ins this week felt heavy. A calm, caring conversation may help."
    return "Mostly positive or neutral check-ins this week."


@router.get("/mood-summary")
async def mood_summary(parent: dict = Depends(get_current_parent)):
    """Last 7 days, per child. Counts only, never notes or what was searched."""
    since = datetime.now(timezone.utc) - timedelta(days=7)
    students = [s async for s in db.students.find({"parent_id": parent["_id"]}, {"full_name": 1})]

    result = []
    for s in students:
        counts = {m: 0 for m in MOODS}
        help_requests = 0
        async for r in db.mood_records.find(
            {"student_id": s["_id"], "created_at": {"$gte": since}}, {"mood": 1, "needs_help": 1}
        ):
            counts[r["mood"]] = counts.get(r["mood"], 0) + 1
            if r.get("needs_help"):
                help_requests += 1

        total = sum(counts.values())
        heavy = sum(counts[m] for m in HEAVY)
        alerts = await db.safety_events.count_documents({
            "student_id": s["_id"], "created_at": {"$gte": since}, "severity": {"$in": ["attention", "urgent"]},
        })
        result.append({
            "student_name": s["full_name"],
            "total_checkins": total,
            "counts": counts,
            "help_requests": help_requests,
            "alerts": alerts,
            "summary": summary_sentence(total, heavy, help_requests),
        })
    return ok("Summary loaded.", result)