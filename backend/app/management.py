"""Administrative operations. Aggregate reporting excludes member records."""
from datetime import UTC, datetime, timedelta
from secrets import token_hex
from typing import Literal
from fastapi import Depends, HTTPException, Query
from pydantic import BaseModel,ConfigDict,Field,SecretStr
from sqlalchemy import select,func,delete
from sqlalchemy.exc import IntegrityError
from argon2.exceptions import VerifyMismatchError
from .db import User,Login,Exercise,Entry,Report,Completion,Editorial,AdminEvent,audit,controls
from .subscriptions import describe
from .permissions import allows, effective, LABELS, GRANTS
from .db import Conversation
from .nutrition import FOODS,catalog


class Strict(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)


class UserAction(Strict):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=False)
    action: Literal["suspend","restore","promote","demote","revoke","assign","permissions","remove"]
    access: list[str] | None = Field(default=None,max_length=20)
    expected: str | None = None
    role: str | None = None
    password: SecretStr = Field(min_length=12,max_length=128)


class FieldReview(Strict):
    session: str = Field(pattern=r"^[a-zA-Z0-9_-]{4,40}$")
    exercise: int = Field(ge=0)
    exercise_revision: int = Field(gt=0)
    unit: Literal["reps","seconds"]
    observed: int = Field(ge=0,le=86400)
    estimated: int = Field(ge=0,le=86400)
    view: Literal["front","side","angled"]
    outcome: Literal["correct","missed","false cue","uncertain"]
    cue: str = Field(min_length=3,max_length=400)
    consent: Literal[True]
    qualified: Literal[True]


class Settings(Strict):
    banner: str = Field(default="",max_length=180)
    featured: bool = True
    tour: bool = True
    faq: bool = True
    signup: bool
    posting: bool
    notice: str = Field(max_length=220)


class Move(Strict):
    id: int = Field(ge=0,le=2147483647)
    sets: int = Field(ge=1,le=8)
    reps: int = Field(ge=1,le=60)


class Workout(Strict):
    name: str = Field(min_length=1,max_length=50)
    description: str = Field(min_length=1,max_length=500)
    moves: list[Move] = Field(min_length=1,max_length=30)


class Ingredient(Strict):
    id: int
    grams: int = Field(ge=1,le=5000)


class Recipe(Strict):
    title: str = Field(min_length=1,max_length=100)
    slot: Literal["breakfast","lunch","dinner","snack"]
    minutes: int = Field(ge=1,le=720)
    steps: str = Field(min_length=1,max_length=3000)
    ingredients: list[Ingredient] = Field(min_length=1,max_length=30)


def routes(api,db_type,current,throttle,hasher):
    def require(*permissions):
        def check(user:User=Depends(current)):
            if not any(allows(user,p) for p in permissions):
                raise HTTPException(403,"Insufficient permissions.")
            return user
        return check

    def store(db,actor,key,kind,revision,body,published):
        row=db.scalar(select(Editorial).where(Editorial.key==key).with_for_update())
        if (row.revision if row else 0)!=revision or (row and row.kind!=kind):
            raise HTTPException(409,"Content changed. Reload before editing.")
        if not row:
            row=Editorial(key=key,kind=kind)
            db.add(row)
        row.revision=revision+1
        row.body=body
        row.published=published
        audit(db,actor,f"{kind} {key} · {'published' if published else 'archived'} v{row.revision}")
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(409,"Reload to view the latest version.")
        return dict(key=key,revision=row.revision)

    @api.get("/admin/overview")
    def overview(db:db_type, period:Literal["7","30","90"]="30", user:User=Depends(require(*GRANTS["admin"]))):
        def count(model,*where):
            return db.scalar(select(func.count()).select_from(model).where(*where))
        now=datetime.now(UTC)
        start=now.replace(hour=0,minute=0,second=0,microsecond=0)-timedelta(days=int(period)-1)
        access=effective(user)
        series=[dict(day=str((start+timedelta(days=i)).date()),members=0,workouts=0,posts=0) for i in range(int(period))]
        for field,label in [(User.created_at,"members"),(Completion.finished,"workouts"),(Entry.created,"posts")]:
            day=func.date(func.timezone("UTC",field))
            for stamp,n in db.execute(select(day,func.count()).where(field>=start,field<=now).group_by(day)):
                series[(stamp-start.date()).days][label]=n
        active=db.scalar(select(func.count(func.distinct(Completion.user_id))).where(Completion.finished>=start))
        settings=db.get(Editorial,"settings")
        return dict(selfId=user.id,role=user.role,access=access,labels=LABELS,grants=GRANTS,
            staff=dict(db.execute(select(User.role,func.count()).group_by(User.role)).all()) if "roles" in access else {},
            conversations=count(Conversation) if "ai" in access else 0,
            users=count(User) if "users" in access else 0,suspended=count(User,User.suspended) if "users" in access else 0,
            sessions=count(Login,Login.expires>now) if "sessions" in access else 0,exercises=count(Exercise,~Exercise.archived),
            reports=count(Report,~Report.closed) if "moderation" in access else 0,active=active if "analytics" in access else 0,series=series if "analytics" in access else [],
            settings=controls(db),revision=settings.revision if settings else 0,
            events=[dict(actor=e.actor,at=e.created,operation=e.operation) for e in db.scalars(
                select(AdminEvent).order_by(AdminEvent.id.desc()).limit(50))] if "audit" in access else [])

    @api.get("/admin/users")
    def users(db:db_type,q:str=Query("",max_length=100),role:str="",offset:int=Query(0,ge=0),user:User=Depends(require("users"))):
        cond=User.name.icontains(q,autoescape=True)|User.email.icontains(q,autoescape=True)|(func.concat("Member ",User.id).icontains(q,autoescape=True))
        if role=="staff":
            cond=cond & (User.role!="user")
        elif role:
            cond=cond & (User.role==role)
        rows=db.scalars(select(User).where(cond).order_by(User.id.desc()).offset(offset).limit(20))
        return dict(total=db.scalar(select(func.count(User.id)).where(cond)),
            users=[dict(id=u.id,access=effective(u) if allows(user,"roles") else [],name=u.name,email=u.email,created=u.created_at,role=u.role,suspended=u.suspended,membership=describe(db,u.id) if allows(user,"plans") else None) for u in rows])

    @api.put("/admin/users/{uid}",dependencies=[Depends(throttle)])
    def manage(uid:int,data:UserAction,db:db_type,user:User=Depends(require("users"))):
        if uid==user.id:
            raise HTTPException(403,"You cannot change your own access here.")
        # Serialize privilege changes so two administrators cannot disable one another concurrently.
        locked={u.id:u for u in db.scalars(select(User).where(User.id.in_([uid,user.id])).order_by(User.id).with_for_update().execution_options(populate_existing=True))}
        scope={"revoke":"sessions","suspend":"suspend","restore":"suspend"}.get(data.action,"roles")
        if user.suspended or not allows(user,scope):
            raise HTTPException(403,"Administrator access required.")
        try:
            hasher.verify(user.password_hash,data.password.get_secret_value())
        except VerifyMismatchError:
            raise HTTPException(403,"Confirm your administrator password.")
        target=locked.get(uid)
        if not target:
            raise HTTPException(404,"User unavailable.")
        if target.role!="user" and not allows(user,"roles"):
            raise HTTPException(403,"Only owners may manage staff.")
        detail=data.action
        if data.expected is not None and target.role!=data.expected:
            raise HTTPException(409,"The role changed. Refresh this account.")
        policy_key=f"staff:{uid}"
        if data.action=="permissions":
            if target.role in ("admin","user") or data.expected!=target.role:
                raise HTTPException(403,"Choose a staff role to limit its permissions.")
            chosen=set(data.access or [])
            if not chosen or not chosen.issubset(GRANTS[target.role]):
                raise HTTPException(422,"Select permissions from this role or remove staff access.")
            if chosen.intersection({"sessions","suspend"}) and "users" not in chosen:
                raise HTTPException(422,"Session and suspension controls also require Users.")
            db.merge(Editorial(key=policy_key,kind="staff",revision=1,published=False,
                body={"role":target.role,"access":sorted(chosen)}))
            detail="Updated permissions "+", ".join(sorted(chosen))
        elif scope=="roles":
            if data.action=="remove":
                if target.role=="user" or data.expected!=target.role:
                    raise HTTPException(409,"Refresh the staff account before removing access.")
                data.role="user"
            db.execute(delete(Editorial).where(Editorial.key==policy_key))
            role={"promote":"platform","demote":"user"}.get(data.action,data.role)
            if role not in GRANTS:
                raise HTTPException(422,"Choose a valid role.")
            detail=f"Role {target.role} → {role}"
            target.role=role
        elif data.action in ("suspend","restore"):
            target.suspended=data.action=="suspend"
        db.execute(delete(Login).where(Login.user_id==uid))
        audit(db,user.id,f"{detail} · Member {uid}")
        db.commit()
        return {"saved":True}

    @api.get("/admin/reviews")
    def reviews(db:db_type,user:User=Depends(require("reviews"))):
        items=db.execute(select(Exercise.id,Exercise.name,Exercise.revision).where(~Exercise.archived).order_by(Exercise.name)).all()
        rows=db.scalars(select(Editorial).where(Editorial.kind=="field_review",Editorial.published))
        return dict(exercises=[dict(id=i,name=n,revision=r) for i,n,r in items],
                    records=[dict(**row.body,revision=row.revision) for row in rows])

    @api.put("/admin/reviews")
    def review(data:FieldReview,db:db_type,revision:int=0,user:User=Depends(require("reviews"))):
        ex=db.get(Exercise,data.exercise)
        if not ex or ex.archived or ex.revision!=data.exercise_revision:
            raise HTTPException(409,"Exercise changed. Refresh the catalogue.")
        key=f"review:{data.exercise}:{data.session}"
        old=db.get(Editorial,key)
        if old and old.body.get("reviewer")!=user.id and user.role!="admin":
            raise HTTPException(403,"Another reviewer owns this session.")
        from datetime import datetime, timezone
        return store(db,user.id,key,"field_review",revision,dict(**data.model_dump(),reviewer=user.id,
            reviewed=datetime.now(timezone.utc).isoformat()),True)

    @api.put("/admin/reviews/{eid}/{code}")
    def withdraw_review(eid:int,code:str,revision:int,db:db_type,user:User=Depends(require("roles"))):
        row=db.scalar(select(Editorial).where(Editorial.key==f"review:{eid}:{code}").with_for_update())
        if not row or row.kind!="field_review" or row.revision!=revision:
            raise HTTPException(409,"Review unavailable or changed.")
        db.delete(row)
        audit(db,user.id,f"Removed review for exercise {eid}")
        db.commit()
        return {"saved":True}

    @api.get("/site")
    def site(db:db_type):
        value=controls(db)
        return {k:value.get(k, "" if k=="banner" else True) for k in ("banner","featured","tour","faq")}

    @api.put("/admin/settings")
    def settings(data:Settings,revision:int,db:db_type,user:User=Depends(require("settings"))):
        return store(db,user.id,"settings","settings",revision,data.model_dump(),True)

    @api.get("/admin/content")
    def content(db:db_type,user:User=Depends(require("nutrition","workouts"))):
        return dict(workouts=[dict(**r.body,key=r.key,revision=r.revision,published=r.published)
            for r in db.scalars(select(Editorial).where(Editorial.kind=="workout").order_by(Editorial.key))] if allows(user,"workouts") else [],
            recipes=list(catalog(db).values()) if allows(user,"nutrition") else [],foods=[dict(id=f["id"],name=f["name"],allergen=f["allergen"]) for f in FOODS.values()] if allows(user,"nutrition") else [])

    @api.put("/admin/workouts")
    def save_workout(data:Workout,db:db_type,published:bool,revision:int,key:str="",user:User=Depends(require("workouts"))):
        if key and (not key.startswith("w-") or not db.get(Editorial,key)):
            raise HTTPException(404,"Unknown template.")
        ids={m.id for m in data.moves}
        if len(ids)!=len(data.moves) or (published and ids!=set(db.scalars(select(Exercise.id).where(Exercise.id.in_(ids),~Exercise.archived)))):
            raise HTTPException(422,"Choose distinct active exercises.")
        return store(db,user.id,key or "w-"+token_hex(10),"workout",revision,data.model_dump(),published)

    @api.put("/admin/recipes")
    def save_recipe(data:Recipe,db:db_type,published:bool,revision:int,key:str="",user:User=Depends(require("nutrition"))):
        old=catalog(db).get(key)
        if key and not old:
            raise HTTPException(404,"Unknown recipe.")
        if old and old["slot"]!=data.slot:
            raise HTTPException(422,"Existing recipes must keep their meal slot.")
        ids={i.id for i in data.ingredients}
        if ids-FOODS.keys() or len(ids)!=len(data.ingredients):
            raise HTTPException(422,"Choose distinct food library ingredients.")
        body=data.model_dump()
        body["tags"]=sorted({FOODS[n]["allergen"] for n in ids}-{""})
        return store(db,user.id,key or "r-"+token_hex(10),"recipe",revision,body,published)

    @api.get("/workout-templates")
    def templates(db:db_type,user:User=Depends(current)):
        rows=list(db.scalars(select(Editorial).where(Editorial.kind=="workout",Editorial.published)))
        ids={m["id"] for r in rows for m in r.body["moves"]}
        active=set(db.scalars(select(Exercise.id).where(Exercise.id.in_(ids),~Exercise.archived)))
        return [dict(key=r.key,**r.body) for r in rows if all(m["id"] in active for m in r.body["moves"])]

