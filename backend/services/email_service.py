import asyncio
import hashlib
import hmac
import html
import json
import secrets
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

from config import settings
from database import db

CODE_MINUTES = 10
RESEND_SECONDS = 60
MAX_TRIES = 5


class EmailError(Exception):
    pass


def _aware(dt: datetime) -> datetime:
    # MongoDB returns dates without a timezone
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def _hash_code(email: str, purpose: str, code: str) -> str:
    message = f"{email}|{purpose}|{code}".encode()
    return hmac.new(settings.jwt_secret.encode(), message, hashlib.sha256).hexdigest()


def _send_sync(to_email: str, subject: str, html_body: str):
    payload = {
        "sender": {"name": settings.mail_sender_name, "email": settings.mail_sender_email},
        "to": [{"email": to_email}],
        "subject": subject,
        "htmlContent": html_body,
    }
    request = urllib.request.Request(
        "https://api.brevo.com/v3/smtp/email",
        data=json.dumps(payload).encode(),
        headers={
            "api-key": settings.brevo_api_key,
            "content-type": "application/json",
            "accept": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=15):
            return
    except urllib.error.HTTPError as e:
        print("Email service refused the message. Status:", e.code)
        raise EmailError("The email service refused the message.")
    except Exception as e:
        print("Email could not be sent:", type(e).__name__)
        raise EmailError("Could not reach the email service.")


async def send_email(to_email: str, subject: str, html_body: str, dev_text: str):
    if not settings.brevo_api_key or not settings.mail_sender_email:
        if settings.environment.lower() == "production":
            print("Email is not set up on the server (BREVO_API_KEY / MAIL_SENDER_EMAIL).")
            raise EmailError("Email is not set up.")
        print("\n[DEV MODE: no email service set up] " + dev_text + "\n")
        return
    await asyncio.to_thread(_send_sync, to_email, subject, html_body)


async def issue_code(email: str, purpose: str, name: str) -> bool:
    """Makes and emails a 6-digit code. Returns False if one was sent less than a minute ago."""
    now = datetime.now(timezone.utc)
    existing = await db.email_codes.find_one({"email": email, "purpose": purpose})
    if existing and (now - _aware(existing["created_at"])).total_seconds() < RESEND_SECONDS:
        return False

    code = f"{secrets.randbelow(1_000_000):06d}"
    await db.email_codes.update_one(
        {"email": email, "purpose": purpose},
        {"$set": {
            "code_hash": _hash_code(email, purpose, code),
            "attempts": 0,
            "created_at": now,
            "expires_at": now + timedelta(minutes=CODE_MINUTES),
        }},
        upsert=True,
    )

    if purpose == "verify":
        subject = "Your SAFEGUARD verification code"
        intro = "Use this code to verify your email address and finish creating your SAFEGUARD account."
    else:
        subject = "Your SAFEGUARD password reset code"
        intro = "Use this code to choose a new password for your SAFEGUARD account."

    body = (
        "<div style='font-family:Arial,sans-serif;max-width:480px;margin:auto'>"
        "<h2>🛡️ SAFEGUARD</h2>"
        f"<p>Hello {html.escape(name)},</p><p>{intro}</p>"
        f"<p style='font-size:34px;font-weight:bold;letter-spacing:8px'>{code}</p>"
        f"<p>This code works for {CODE_MINUTES} minutes. If you did not ask for it, you can ignore this email.</p>"
        "</div>"
    )
    await send_email(email, subject, body, f"{purpose.upper()} code for {email}: {code}")
    return True


async def check_code(email: str, purpose: str, code: str) -> bool:
    """True only for a correct, unexpired code. Each code works once, with 5 tries."""
    record = await db.email_codes.find_one({"email": email, "purpose": purpose})
    if not record:
        return False
    now = datetime.now(timezone.utc)
    if now > _aware(record["expires_at"]) or record.get("attempts", 0) >= MAX_TRIES:
        await db.email_codes.delete_one({"_id": record["_id"]})
        return False
    if not hmac.compare_digest(record["code_hash"], _hash_code(email, purpose, code)):
        await db.email_codes.update_one({"_id": record["_id"]}, {"$inc": {"attempts": 1}})
        return False
    await db.email_codes.delete_one({"_id": record["_id"]})
    return True


async def send_urgent_parent_alert(parent_email: str, parent_name: str, child_name: str):
    """Tells the parent that an urgent alert is waiting. Never includes what the child did."""
    body = (
        "<div style='font-family:Arial,sans-serif;max-width:480px;margin:auto'>"
        "<h2>🛡️ SAFEGUARD</h2>"
        f"<p>Hello {html.escape(parent_name)},</p>"
        f"<p>An <b>urgent</b> safety alert was raised for <b>{html.escape(child_name)}</b>.</p>"
        "<p>Please log in to SAFEGUARD and check the Notifications page. "
        "Then check in with your child gently and in person, as soon as you can.</p>"
        "<p>If you think your child may be in danger, call <b>112</b>. "
        "For guidance you can call Child Helpline <b>1098</b> or Tele-MANAS <b>14416</b>.</p>"
        "<p style='font-size:12px;color:#666'>For privacy, this email does not say what was searched or written.</p>"
        "</div>"
    )
    await send_email(parent_email, "SAFEGUARD: an urgent alert needs your attention", body,
                     f"URGENT alert for {parent_email} about {child_name}")