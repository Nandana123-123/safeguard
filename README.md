# SAFEGUARD: Child Digital Safety and Wellness Platform

A web platform that supports children under 18 online, helps parents stay informed,
and shows emergency help. Built with HTML/CSS/JavaScript, FastAPI and MongoDB.

## Features
- Parent registration and login (JWT, hashed passwords)
- Child profiles with unique Student Safety IDs (SG-XXXXXX)
- Student login with Safety ID and 6-digit PIN (lockout after 5 wrong tries)
- Student dashboard, mood tracker, emergency help page (112, 1098, 14416)
- Safety check with context-aware rules, supportive intervention page
- Parent notifications (3 levels) with acknowledge, event history, trusted contacts
- Rate limiting, audit log, security headers, account and data deletion

## Honest limits
- The website cannot watch other sites or apps. The "simulation" page
  (`safety-support.html?demo=1`) is a demo only. Real monitoring needs a browser extension.
- The detection rules are a simple starter and need expert review before real use.
- Verify all helpline numbers before launch, and get legal review (India DPDP Act).

## Run locally
1. Install Python 3.12+ and VS Code (with the Live Server extension).
2. Create a free MongoDB Atlas cluster and a database user. Allow your IP in Network Access.
3. In `backend`:
   ```
   python -m venv venv
   venv\Scripts\activate
   pip install -r requirements.txt
   ```
4. Copy `.env.example` to `.env` and fill in the values. Make a secret with:
   `python -c "import secrets; print(secrets.token_hex(32))"`
5. Start the API: `python -m uvicorn main:app --reload` (test page: http://127.0.0.1:8000/docs)
6. Right-click `frontend/index.html` and choose Open with Live Server.

## Test the main flow
1. Register a parent, then add a child and copy the Safety ID.
2. In a private window, open Student Login, choose a PIN, and log in.
3. Save a mood. Tick "I need help right now" and check the parent's notifications.
4. Open `safety-support.html?demo=1` as the student and run the sample searches.

## Deploy
- Database: MongoDB Atlas
- Backend: Render web service (root directory `backend`)
  Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips="*"`
- Frontend: Netlify (publish directory `frontend`, no build command)
- Set `ENVIRONMENT=production` and `CORS_ORIGINS` to the frontend address.

## Security notes
Never commit `.env`. Use a strong unique database password and JWT secret.
Passwords and PINs are stored only as hashes. Search text is never saved.