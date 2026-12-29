from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from secrets import token_urlsafe
from threading import Lock
from time import monotonic
from typing import Annotated, Literal

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from .permissions import allows
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
import logging
from sqlalchemy.orm import Session

from . import library
from .account import routes, Details
from .db import controls, Training, Completion, Login, User, get_db, settings

from . import billing
app = FastAPI(lifespan=billing.lifespan,title="FitAI Pro", version="1.0")
api = APIRouter(prefix="/api/v1")
db_type = Annotated[Session, Depends(get_db)]
hasher = PasswordHasher()
dummy = hasher.hash(token_urlsafe(32))
cookie = "fitai_session"
attempts = defaultdict(deque)
lock = Lock()


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: EmailStr
    password: SecretStr = Field(min_length=12, max_length=128)


class Registration(Credentials):
    name: str = Field(min_length=1, max_length=80, pattern=r"\S")
    experience: Literal["Beginner", "Intermediate", "Advanced"]


class Profile(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    name: str
    email: str
    experience: str
    role: str
    notice: str = ""


@app.exception_handler(RequestValidationError)
async def invalid(request, error):
    if "/billing/" in request.url.path:
        return JSONResponse(status_code=422,content={"detail":"Check the billing fields."})
    if "/admin/" in request.url.path:
        return JSONResponse(status_code=422, content={"detail":"Check the required fields and numeric limits."})
    if "/community" in request.url.path or "/measurements" in request.url.path:
        return JSONResponse(status_code=422,content={"detail":"Check your entry and try again."})
    if "/exercises" in request.url.path:
        return JSONResponse(status_code=422, content={"detail":"Check the exercise fields, video ID and numeric limits."})
    if "/meal-board" in request.url.path or "/nutrition/" in request.url.path or "/account/" in request.url.path:
        return JSONResponse(status_code=422, content={"detail":"Check the fields and try again."})
    if request.url.path.endswith(("/preferences", "/plan", "/history", "/coach")):
        return JSONResponse(status_code=422, content={"detail":"Check your training details."})
    return JSONResponse(status_code=422, content={"detail": "Check email, name and password length (12–128 characters)."})


@app.exception_handler(SQLAlchemyError)
async def database_error(request, error):
    logging.error("Database request failed (%s)", type(error).__name__)
    return JSONResponse(status_code=503,content={"detail":"Service unavailable. Please retry."})


def allowed_origins():
    primary=settings.app_origin.rstrip("/")
    allowed={primary}
    if not settings.cookie_secure and primary in {
        f"http://{host}:{port}" for host in ("localhost","127.0.0.1") for port in (3000,3100)
    }:
        allowed.update(f"http://{host}:{port}" for host in ("localhost","127.0.0.1") for port in (3000,3100))
    return allowed


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method not in ("GET", "HEAD", "OPTIONS") and request.url.path!="/api/v1/billing/webhook":
        if request.headers.get("origin") not in allowed_origins():
            return JSONResponse({"detail": "Invalid origin"}, status_code=403)
    result = await call_next(request)
    result.headers["Cache-Control"] = "no-store"
    result.headers["X-Content-Type-Options"]="nosniff"
    return result


def throttle(request: Request):
    # Single-process development limit. Use shared rate limiting for multi-worker hosting.
    now = monotonic()
    with lock:
        scope = "admin" if "/admin/" in request.url.path else "community" if "/community" in request.url.path else "coach" if request.url.path.endswith("/coach") else "account"
        hits = attempts[(scope,request.client.host)]
        while hits and hits[0] < now - 60:
            hits.popleft()
        if len(hits) >= 20:
            raise HTTPException(429, "Try again in one minute.")
        hits.append(now)


def digest(token):
    return sha256(token.encode()).hexdigest()


def issue(user, request, response, db):
    verified_hash=user.password_hash
    db.refresh(user,with_for_update=True)
    if user.suspended or verified_hash!=user.password_hash:
        raise HTTPException(401,"Sign-in unavailable.")
    token = token_urlsafe(32)
    db.execute(delete(Login).where(Login.digest == digest(request.cookies.get(cookie, ""))))
    db.add(Login(user_id=user.id, digest=digest(token), expires=datetime.now(UTC)+timedelta(days=7)))
    db.commit()
    response.delete_cookie(cookie, path="/api")
    response.set_cookie(cookie, token, max_age=604800, httponly=True,
                        secure=settings.cookie_secure, samesite="lax", path="/")
    return user


def current(request: Request, db: db_type):
    user = db.scalar(select(User).join(Login).where(
        Login.digest == digest(request.cookies.get(cookie, "")), Login.expires > func.now(), ~User.suspended))
    if not user:
        raise HTTPException(401, "Sign in required.")
    return user


@api.get("/health")
def health(db: db_type):
    db.execute(select(User.id).limit(1))
    return {"status": "ok"}


@api.post("/register", status_code=201, response_model=Profile, dependencies=[Depends(throttle)])
def register(data: Registration, request: Request, response: Response, db: db_type):
    if not controls(db)["signup"]:
        raise HTTPException(403,"Registration is temporarily closed.")
    user = User(email=data.email.lower(), name=data.name.strip(), experience=data.experience,
                password_hash=hasher.hash(data.password.get_secret_value()))
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Registration failed. Try signing in.")
    return issue(user, request, response, db)


@api.post("/login", response_model=Profile, dependencies=[Depends(throttle)])
def login(data: Credentials, request: Request, response: Response, db: db_type):
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    try:
        hasher.verify(user.password_hash if user else dummy, data.password.get_secret_value())
    except VerifyMismatchError:
        raise HTTPException(401, "Invalid email or password.")
    if not user:
        raise HTTPException(401, "Invalid email or password.")
    return issue(user, request, response, db)


@api.get("/me", response_model=Profile)
def profile(db:db_type, user: User = Depends(current)):
    return Profile.model_validate(user).model_copy(update={"notice":controls(db)["notice"]})


@api.post("/logout")
def logout(request: Request, response: Response, db: db_type):
    db.execute(delete(Login).where(Login.digest == digest(request.cookies.get(cookie, ""))))
    db.commit()
    response.delete_cookie(cookie, path="/api")
    response.delete_cookie(cookie, path="/")
    return {"signed_out": True}


@api.get("/admin/stats")
def stats(db: db_type, user: User = Depends(current)):
    if not allows(user,"analytics"):
        raise HTTPException(403, "Admin required.")
    return {"users": db.scalar(select(func.count(User.id)))}



class Move(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: int = Field(ge=0, le=2147483647)
    sets: int = Field(ge=1, le=8)
    reps: int = Field(ge=1, le=60)
    kg: float | None = Field(default=None, ge=0, le=2000, allow_inf_nan=False)
    unit: Literal["seconds","reps"] | None = None


class Routine(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(max_length=50)
    moves: list[Move] = Field(max_length=1016)
    date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")


class Plan(Routine):
    saved: list[Routine] = Field(default_factory=list, max_length=50)
    calendar: list[Routine] = Field(default_factory=list, max_length=100)


class Preferences(BaseModel):
    preferences: Details | None = None
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=80, pattern=r"\S")
    experience: Literal["Beginner", "Intermediate", "Advanced"]
    goal: str = Field(min_length=1, max_length=80, pattern=r"\S")
    days: int = Field(ge=1, le=7)


class Finished(BaseModel):
    plan: Routine
    seconds: int = Field(ge=0, le=86400)


def training(db: db_type, user: User = Depends(current)):
    from sqlalchemy.dialects.postgresql import insert
    if not db.get(Training, user.id):
        db.execute(insert(Training).values(user_id=user.id, plan={"name":"My workout","moves":[]},
                   goal="", days=3).on_conflict_do_nothing())
        db.commit()
    return db.get(Training, user.id)


@api.get("/training")
def load_training(db: db_type, data: Training = Depends(training), user: User = Depends(current)):
    history = db.scalars(select(Completion).where(Completion.user_id == data.user_id)
                         .order_by(Completion.id.desc()).limit(30)).all()
    return {"experience":user.experience,"plan":data.plan, "goal":data.goal, "days":data.days, "history":history,"preferences":Details(**data.preferences)}


@api.put("/plan")
def save_plan(plan: Plan, db: db_type, data: Training = Depends(training)):
    dates = [r.date for r in plan.calendar]
    if None in dates or len(set(dates)) != len(dates):
        raise HTTPException(422, "Use one workout per day.")
    try:
        for day in dates:
            datetime.strptime(day, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(422, "Invalid workout date.")
    ids = {m.id: m for r in [plan, *plan.saved, *plan.calendar] for m in r.moves}
    library.check_moves(db, Routine(name="", moves=list(ids.values())[:1016]))
    if len(ids) > 1016:
        raise HTTPException(422, "Too many different exercises.")
    subscriptions.check_saved(db,data,len(plan.saved))
    data.plan = plan.model_dump(exclude_defaults=True)
    db.commit()
    return data.plan


@api.put("/preferences", response_model=Profile)
def preferences(body: Preferences, db: db_type, user: User = Depends(current), data: Training = Depends(training)):
    user.name, user.experience = body.name.strip(), body.experience
    if body.preferences is not None:
        data.preferences = body.preferences.model_dump()
    data.goal, data.days = body.goal.strip(), body.days
    db.commit()
    return user


@api.post("/history", status_code=201)
def complete(body: Finished, db: db_type, user: User = Depends(current)):
    if not body.plan.moves:
        raise HTTPException(422, "Choose a workout first.")
    library.check_moves(db, body.plan)
    entry = Completion(user_id=user.id, plan=body.plan.model_dump(exclude_defaults=True), seconds=body.seconds)
    db.add(entry)
    db.commit()
    return entry


routes(api, db_type, current, throttle, hasher, digest, cookie)
library.routes(api, db_type, current)
from . import coach
coach.routes(api, db_type, current, throttle)
from . import nutrition
nutrition.routes(api, db_type, current)
from . import social
social.routes(api,db_type,current,throttle)
from . import management
management.routes(api,db_type,current,throttle,hasher)
from . import subscriptions
subscriptions.routes(api,db_type,current,throttle,hasher)
from . import videos
videos.routes(api,db_type,current,digest,cookie)
from . import business
business.routes(api,db_type,current,throttle)
billing.routes(api,db_type,current,throttle,hasher)
app.include_router(api)

