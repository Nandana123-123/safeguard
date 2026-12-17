from datetime import datetime, timezone
from database import db


async def audit(action: str, request=None, actor_role: str = None, actor_id=None,
                success: bool = True):
    """Saves WHO did WHAT and WHEN. Never saves passwords, PINs or private text."""
    try:
        await db.audit_logs.insert_one({
            "action": action,
            "actor_role": actor_role,
            "actor_id": actor_id,
            "ip": request.client.host if request and request.client else None,
            "success": success,
            "created_at": datetime.now(timezone.utc),
        })
    except Exception:
        pass  # a logging problem must never stop the user's request