from datetime import date
from secrets import token_urlsafe
from typing import Literal

from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, EmailStr, Field, SecretStr
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert

from .db import Login, Nutrition, User


class Details(BaseModel):
    model_config = ConfigDict(extra="forbid")
    duration: int = Field(default=30, ge=5, le=240)
    environment: Literal["Home", "Gym", "Both"] = "Both"
    equipment: str = Field(default="", max_length=240)
    limitations: str = Field(default="", max_length=400)
    goals: list[Literal["Strength", "Endurance", "Mobility", "General fitness"]] = Field(default_factory=list, max_length=4)


class Daily(BaseModel):
    model_config = ConfigDict(extra="forbid")
    glasses: int = Field(ge=0, le=100)
    breakfast: str = Field(default="", max_length=300)
    lunch: str = Field(default="", max_length=300)
    dinner: str = Field(default="", max_length=300)
    snack: str = Field(default="", max_length=300)


class Confirm(BaseModel):
    model_config = ConfigDict(extra="forbid")
    password: SecretStr = Field(min_length=12, max_length=128)


class Change(Confirm):
    new_password: SecretStr = Field(min_length=12, max_length=128)


class Reset(Confirm):
    email: EmailStr
    code: SecretStr = Field(min_length=20, max_length=100)


def routes(api, db_type, current, throttle, hasher, digest, cookie):
    def verify(db, user, data):
        db.refresh(user, with_for_update=True)
        try:
            hasher.verify(user.password_hash, data.password.get_secret_value())
        except VerifyMismatchError:
            raise HTTPException(403, "Check your current password.")

    def replace(db, user, password, response):
        user.password_hash = hasher.hash(password.get_secret_value())
        user.recovery_hash = None
        db.execute(delete(Login).where(Login.user_id == user.id))
        db.commit()
        response.delete_cookie(cookie, path="/api")
        response.delete_cookie(cookie, path="/")
        return {"updated": True}

    @api.post("/account/code", dependencies=[Depends(throttle)])
    def generate(data: Confirm, db: db_type, user: User = Depends(current)):
        verify(db, user, data)
        code = token_urlsafe(32)
        user.recovery_hash = digest(code)
        db.commit()
        return {"code": code}

    @api.post("/account/change", dependencies=[Depends(throttle)])
    def change(data: Change, response: Response, db: db_type, user: User = Depends(current)):
        verify(db, user, data)
        return replace(db, user, data.new_password, response)

    @api.post("/account/reset", dependencies=[Depends(throttle)])
    def reset(data: Reset, response: Response, db: db_type):
        user = db.scalar(select(User).where(User.email == data.email.lower(),
            User.recovery_hash == digest(data.code.get_secret_value())).with_for_update())
        if not user:
            raise HTTPException(400, "Invalid email or recovery code.")
        return replace(db, user, data.password, response)

    @api.get("/nutrition/{day}", response_model=Daily)
    def read(day: date, db: db_type, user: User = Depends(current)):
        row = db.get(Nutrition, (user.id, day))
        return Daily(glasses=row.glasses, **row.meals) if row else Daily(glasses=0)

    @api.put("/nutrition/{day}", response_model=Daily)
    def save(day: date, data: Daily, db: db_type, user: User = Depends(current)):
        values = dict(glasses=data.glasses, meals=data.model_dump(exclude={"glasses"}))
        db.execute(insert(Nutrition).values(user_id=user.id, day=day, **values)
                   .on_conflict_do_update(index_elements=["user_id", "day"], set_=values))
        db.commit()
        return data

    @api.get("/activity")
    def activity(db: db_type, user: User = Depends(current)):
        from .db import Completion
        from datetime import UTC, datetime, timedelta
        rows = db.scalars(select(Completion).where(Completion.user_id == user.id,
            Completion.finished >= datetime.now(UTC) - timedelta(days=31)))
        return [{"finished": row.finished, "seconds": row.seconds,
                 "sets": sum(m["sets"] for m in row.plan["moves"])} for row in rows]
