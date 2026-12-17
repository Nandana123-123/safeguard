from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException

from config import settings
from database import create_indexes
from routes import (auth, students, student_me, mood, contacts, notifications,
                    safety, passkeys, email_auth, devices, insights)
from utils.limiter import limiter


@asynccontextmanager
async def lifespan(app: FastAPI):
    await create_indexes()
    yield


is_prod = settings.environment.lower() == "production"

app = FastAPI(
    title="SAFEGUARD API",
    lifespan=lifespan,
    # The test pages are hidden when the site is hosted
    docs_url=None if is_prod else "/docs",
    redoc_url=None,
    openapi_url=None if is_prod else "/openapi.json",
)

app.state.limiter = limiter


# ---------- Rate limit message in our standard format ----------
@app.exception_handler(RateLimitExceeded)
async def rate_limited(request: Request, exc: RateLimitExceeded):
    return JSONResponse(
        status_code=429,
        content={"success": False, "message": "Too many requests. Please wait a minute and try again.", "data": None},
    )


app.add_middleware(SlowAPIMiddleware)


# ---------- Security headers ----------
@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    if request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store"  # never cache private data
    return response


# CORS is added last so it wraps everything, including error replies
origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


# ---------- Every error comes back in the same format ----------
@app.exception_handler(StarletteHTTPException)
async def http_error(request: Request, exc: StarletteHTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": False, "message": str(exc.detail), "data": None},
    )


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    messages = []
    for err in exc.errors():
        msg = err.get("msg", "Invalid input").replace("Value error, ", "")
        messages.append(msg)
    return JSONResponse(
        status_code=422,
        content={"success": False, "message": " ".join(messages), "data": None},
    )


@app.get("/api/health")
async def health():
    return {"success": True, "message": "SAFEGUARD API is running.", "data": None}


# ---------- API routes (all of these must come BEFORE the website block below) ----------
app.include_router(auth.router)
app.include_router(students.router)
app.include_router(student_me.router)
app.include_router(mood.router)
app.include_router(contacts.router)
app.include_router(notifications.router)
app.include_router(safety.router)
app.include_router(passkeys.router)
app.include_router(email_auth.router)
app.include_router(devices.router)
app.include_router(insights.router)


# ---------- Serve the website itself (must stay LAST) ----------
# The frontend folder sits next to the backend folder.
FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
if FRONTEND_DIR.is_dir():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")