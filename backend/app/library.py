from typing import Literal, Annotated

from .permissions import allows
from fastapi import Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import select, or_, func

from .db import audit, Exercise, User

Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=6000)]


class Details(BaseModel):
    model_config = ConfigDict(extra="forbid")
    description: Text
    steps: list[Text] = Field(min_length=1, max_length=80)
    mistakes: Text
    safety: Text
    sets: int = Field(ge=1, le=8)
    reps: int = Field(ge=1, le=60)
    unit: Literal["reps", "seconds"]
    rest: int = Field(ge=0, le=600)
    youtube: str = Field(default="", pattern=r"^([a-zA-Z0-9_-]{11})?$")
    title: str = Field(default="", max_length=500)
    channel: str = Field(default="", max_length=200)
    local: str = Field(default="", pattern=r"^[a-z0-9-]{0,120}$")
    animation: bool = False
    note: str = Field(default="", max_length=500)


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)
    name: Short
    primary: Short
    secondary: str = Field(max_length=400)
    category: Short
    equipment: Short
    difficulty: Literal["Beginner", "Intermediate", "Advanced"]
    details: Details


def check_moves(db, plan):
    ids = {m.id for m in plan.moves}
    if ids and ids != set(db.scalars(select(Exercise.id).where(Exercise.id.in_(ids), ~Exercise.archived))):
        raise HTTPException(422, "A selected exercise is unavailable. Refresh your plan.")


def routes(api, db_type, current):
    def admin(db:db_type,user: User = Depends(current)):
        db.info["editor"]=user.id
        if not allows(user,"exercises"):
            raise HTTPException(403, "Administrator access required.")

    def find(db, exercise_id, editing=False):
        query = select(Exercise).where(Exercise.id == exercise_id)
        row = db.scalar(query.with_for_update() if editing else query)
        if not row or (row.archived and not editing):
            raise HTTPException(404, "Exercise unavailable.")
        return row

    @api.get("/exercises")
    def listing(db: db_type, q: str = Query("", max_length=150), muscle: str = "",
                equipment: str = "", difficulty: str = "", category: str = "",
                offset: int = Query(0, ge=0), limit: int = Query(24, ge=1, le=100)):
        query = select(Exercise).where(~Exercise.archived)
        for field, value in [(Exercise.category, category), (Exercise.equipment, equipment),
                             (Exercise.difficulty, difficulty)]:
            if value:
                query = query.where(field == value)
        if muscle:
            query = query.where(or_(Exercise.primary == muscle,
                (" · " + Exercise.secondary + " · ").contains(" · " + muscle + " · ", autoescape=True)))
        for term in q.split()[:12]:
            query = query.where(or_(*(col.icontains(term, autoescape=True) for col in
                [Exercise.name, Exercise.primary, Exercise.secondary, Exercise.equipment,
                 Exercise.difficulty, Exercise.category])))
        return {"total":db.scalar(select(func.count()).select_from(query.subquery())),
                "items":db.scalars(query.order_by(Exercise.id).limit(limit).offset(offset)).all()}

    @api.get("/exercises/index")
    def index(db: db_type):
        # Stable IDs make this index usable by both the muscle map and saved plans.
        return [dict(id=r.id, name=r.name, primary=r.primary, secondary=r.secondary,
                     equipment=r.equipment, category=r.category, difficulty=r.difficulty,
                     revision=r.revision, **{k:r.details[k] for k in
                     ("youtube","title","channel","local","animation","note","sets","reps","unit")})
                for r in db.scalars(select(Exercise).where(~Exercise.archived).order_by(Exercise.id))]

    @api.get("/exercises/{exercise_id}")
    def detail(exercise_id: int, db: db_type):
        return find(db, exercise_id)

    @api.get("/admin/exercises/archived", dependencies=[Depends(admin)])
    def archived(db: db_type):
        return db.scalars(select(Exercise).where(Exercise.archived).order_by(Exercise.name)).all()

    def validate(data, old=None):
        d = data.details
        if d.local and (not old or d.local != old.details["local"]):
            raise HTTPException(422, "Only existing local media can be retained.")
        if d.animation and (not old or old.id != 866):
            raise HTTPException(422, "Unknown animation.")
        if not (d.local or d.youtube or d.animation) or (d.local and d.youtube):
            raise HTTPException(422, "Provide a single valid demonstration.")
        if d.youtube and not (d.title.strip() and d.channel.strip()):
            raise HTTPException(422, "Provide the video title and creator.")

    @api.post("/admin/exercises", status_code=201, dependencies=[Depends(admin)])
    def create(data: Record, db: db_type):
        validate(data)
        row = Exercise(**data.model_dump())
        db.add(row)
        db.flush()
        audit(db,db.info["editor"],f"exercise created · {row.id}")
        db.commit()
        return row

    @api.put("/admin/exercises/{exercise_id}", dependencies=[Depends(admin)])
    def update(exercise_id: int, revision: int, data: Record, db: db_type):
        row = find(db, exercise_id, True)
        if row.revision != revision or row.archived:
            raise HTTPException(409, "Exercise changed. Reload before editing.")
        from .videos import Edition
        if any(getattr(data.details,k)!=row.details.get(k) for k in ("youtube","title","channel","animation","local","note")) and db.scalar(
            select(Edition.revision).where(Edition.exercise==exercise_id).limit(1)):
            raise HTTPException(409,"Videos for this exercise are managed in Administration → Videos.")
        validate(data, row)
        for key, value in data.model_dump().items():
            setattr(row, key, value)
        row.revision += 1
        audit(db,db.info["editor"],f"exercise {row.id} · v{row.revision} · {'archived' if row.archived else 'active'}")
        db.commit()
        return row

    def archive(db, exercise_id, revision, flag):
        row = find(db, exercise_id, True)
        if row.revision != revision:
            raise HTTPException(409, "Exercise changed. Reload before editing.")
        row.archived = flag
        row.revision += 1
        audit(db,db.info["editor"],f"exercise {row.id} · v{row.revision} · {'archived' if row.archived else 'active'}")
        db.commit()
        return {"id":row.id, "archived":flag}

    @api.delete("/admin/exercises/{exercise_id}", dependencies=[Depends(admin)])
    def remove(exercise_id: int, revision: int, db: db_type):
        return archive(db, exercise_id, revision, True)

    @api.post("/admin/exercises/{exercise_id}/restore", dependencies=[Depends(admin)])
    def restore(exercise_id: int, revision: int, db: db_type):
        return archive(db, exercise_id, revision, False)
