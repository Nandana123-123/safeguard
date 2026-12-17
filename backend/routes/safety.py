import asyncio
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends

from database import db
from models.safety import SafetyCheck, SafetyEventCreate
from services.email_service import send_urgent_parent_alert
from services.safety_classifier import classify
from utils.deps import get_current_parent, get_current_student

router = APIRouter(prefix="/api/safety", tags=["Safety"])

LABELS = {
    "emotional": "Emotional wellbeing",
    "cyberbullying": "Cyberbullying",
    "exploitation": "Online safety",
    "risky_activity": "Risky online activity",
    "student_request": "Request from your child",
}

# Broad wording only. Never the search text.
TEXTS = {
    ("emotional", "urgent"): ("Urgent safety concern", "{n} may be going through a very hard time and could need support right away. Please check in with them in person, gently."),
    ("emotional", "attention"): ("Needs attention", "{n} may be feeling low or looking for support."),
    ("cyberbullying", "attention"): ("Needs attention", "{n} may be dealing with unkind behaviour online."),
    ("exploitation", "urgent"): ("Urgent safety concern", "{n} may have come across an unsafe contact or request online."),
    ("exploitation", "attention"): ("Needs attention", "{n} may have come across unsafe online content."),
    ("risky_activity", "attention"): ("Needs attention", "{n} may have looked up a risky online challenge."),
}


def ok(message: str, data=None):
    return {"success": True, "message": message, "data": data}


def iso_utc(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


async def _email_parent_urgent(student: dict):
    try:
        parent = await db.parents.find_one({"_id": student["parent_id"]})
        if parent and parent.get("email_verified", True):
            await send_urgent_parent_alert(parent["email"], parent["full_name"], student["full_name"])
    except Exception as e:
        print("Urgent parent email failed:", type(e).__name__)  # never break the child's request


async def record_event(student: dict, category: str, severity: str, source: str,
                       force_notify: bool = False, title: str = None, message: str = None):
    now = datetime.now(timezone.utc)
    simulated = source == "simulation"

    # Decide whether the parent is told
    notify = force_notify or severity == "urgent"
    if severity == "attention" and not notify:
        if simulated:
            notify = True  # so the demo shows all alert levels
        else:
            recent = await db.safety_events.count_documents({
                "student_id": student["_id"],
                "source": {"$ne": "simulation"},
                "severity": {"$in": ["attention", "urgent"]},
                "created_at": {"$gte": now - timedelta(days=7)},
            })
            notify = recent >= 2  # the 3rd event in 7 days

    # Do not flood the parent with repeats
    if notify and not simulated:
        dup = await db.notifications.find_one({
            "student_id": student["_id"], "level": severity, "acknowledged": False,
            "simulated": {"$ne": True}, "created_at": {"$gte": now - timedelta(minutes=30)},
        })
        if dup:
            notify = False

    # Minimal record: no search text, ever
    await db.safety_events.insert_one({
        "student_id": student["_id"], "parent_id": student["parent_id"],
        "category": category, "severity": severity, "source": source,
        "notified": notify, "created_at": now,
    })

    if notify:
        if title is None:
            title, message = TEXTS.get((category, severity), ("Needs attention", "{n} may need support."))
            message = message.format(n=student["full_name"])
        if simulated:
            title = "[Simulation] " + title
        await db.notifications.insert_one({
            "parent_id": student["parent_id"], "student_id": student["_id"],
            "level": severity, "title": title, "message": message,
            "acknowledged": False, "simulated": simulated, "created_at": now,
        })
        if severity == "urgent" and not simulated:
            asyncio.create_task(_email_parent_urgent(student))


@router.post("/check")
async def check(body: SafetyCheck, student: dict = Depends(get_current_student)):
    result = classify(body.text)  # the text is discarded after this line
    if result.severity == "none":
        return ok("No concern found.", {"severity": "none", "show_intervention": False})
    await record_event(student, result.category, result.severity, body.source)
    return ok("A gentle check-in is needed.", {"severity": result.severity, "show_intervention": True})


@router.post("/events", status_code=201)
async def create_event(body: SafetyEventCreate, student: dict = Depends(get_current_student)):
    """The child asks for help or reports something."""
    name = student["full_name"]
    if body.kind == "help_request":
        severity = "urgent"
        title = "Your child asked for someone to listen"
        message = name + " asked for someone to listen. Please check in with them gently, in person, as soon as you can."
    else:
        severity = "attention"
        title = "Your child reported a problem"
        message = name + " used 'Report something'. Please find a calm moment to ask how they are doing."
    await record_event(student, "student_request", severity, "web", True, title, message)
    return ok("Thank you for telling us.", {"severity": severity})


@router.get("/events")
async def list_events(parent: dict = Depends(get_current_parent)):
    docs = [e async for e in db.safety_events.find({"parent_id": parent["_id"]})
            .sort("created_at", -1).limit(30)]
    ids = list({e["student_id"] for e in docs})
    names = {}
    if ids:
        async for s in db.students.find({"_id": {"$in": ids}}, {"full_name": 1}):
            names[s["_id"]] = s["full_name"]
    items = [{
        "id": str(e["_id"]),
        "label": LABELS.get(e["category"], "Safety event"),
        "severity": e["severity"],
        "simulated": e.get("source") == "simulation",
        "student_name": names.get(e["student_id"], "Your child"),
        "created_at": iso_utc(e["created_at"]),
    } for e in docs]
    return ok("Events loaded.", items)


@router.get("/status")
async def status(parent: dict = Depends(get_current_parent)):
    levels = [n["level"] async for n in db.notifications.find(
        {"parent_id": parent["_id"], "acknowledged": False}, {"level": 1})]
    level = "urgent" if "urgent" in levels else "attention" if "attention" in levels else "ok"
    week = await db.safety_events.count_documents({
        "parent_id": parent["_id"],
        "created_at": {"$gte": datetime.now(timezone.utc) - timedelta(days=7)},
    })
    return ok("Status loaded.", {"level": level, "open_alerts": len(levels), "events_last_7_days": week})