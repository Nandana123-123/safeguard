from motor.motor_asyncio import AsyncIOMotorClient
from config import settings

client = AsyncIOMotorClient(settings.mongodb_uri)
db = client[settings.db_name]


async def create_indexes():
    """Runs once when the server starts. Unique indexes stop duplicates."""
    await db.parents.create_index("email", unique=True)
    await db.students.create_index("safety_id", unique=True)
    await db.students.create_index("parent_id")
    await db.trusted_contacts.create_index("parent_id")
    await db.safety_events.create_index([("parent_id", 1), ("created_at", -1)])
    await db.notifications.create_index([("parent_id", 1), ("created_at", -1)])
    await db.mood_records.create_index([("student_id", 1), ("created_at", -1)])
    await db.authentication_records.create_index("student_id")
    await db.audit_logs.create_index("created_at", expireAfterSeconds=31536000)
    # Face Lock
    await db.passkeys.create_index("credential_id", unique=True)
    await db.passkeys.create_index([("owner_role", 1), ("owner_id", 1)])
    await db.webauthn_challenges.create_index("created_at", expireAfterSeconds=600)
    # Email codes
    await db.email_codes.create_index([("email", 1), ("purpose", 1)], unique=True)
    await db.email_codes.create_index("expires_at", expireAfterSeconds=0)
    # Browser Protection
    await db.devices.create_index("student_id")
    await db.devices.create_index("parent_id")
    await db.device_pairings.create_index("student_id", unique=True)
    await db.device_pairings.create_index("expires_at", expireAfterSeconds=0)