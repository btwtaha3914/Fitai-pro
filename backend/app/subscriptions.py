"""Plan revisions, grants and daily counters. Lock the account before changing access or usage."""
from datetime import UTC, datetime, timedelta
from typing import Literal
from fastapi import Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import select, func, DateTime, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.dialects.postgresql import JSONB
from argon2.exceptions import VerifyMismatchError
from .db import Base, User, Training, audit
from .permissions import allows

Tier = Literal["Basic","Premium","Business"]
TIERS = ("Basic","Premium","Business")
FEATURES = {"anatomy":"3D anatomy & instructor","voice":"Voice coaching","meals":"Meal planning & shopping lists",
            "reports":"Advanced analytics & coach recap","videos":"Professional videos","clients":"Client management",
            "uploads":"Private video uploads","branding":"Custom branding"}
FUTURE = []


class Version(Base):
    __tablename__="plan_versions"
    tier: Mapped[str]=mapped_column(primary_key=True)
    revision: Mapped[int]=mapped_column(primary_key=True)
    config: Mapped[dict]=mapped_column(JSONB)


class Membership(Base):
    __tablename__="memberships"
    user_id: Mapped[int]=mapped_column(ForeignKey("users.id",ondelete="CASCADE"),primary_key=True)
    tier: Mapped[str]
    source: Mapped[str]
    expires: Mapped[datetime|None]=mapped_column(DateTime(timezone=True))
    tried: Mapped[bool]=mapped_column(default=False)
    revision: Mapped[int]=mapped_column(default=0)


class Meter(Base):
    __tablename__="daily_usage"
    user_id: Mapped[int]=mapped_column(ForeignKey("users.id",ondelete="CASCADE"),primary_key=True)
    day: Mapped[str]=mapped_column(primary_key=True)
    kind: Mapped[str]=mapped_column(primary_key=True)
    used: Mapped[int]


class Strict(BaseModel):
    model_config=ConfigDict(extra="forbid", strict=True)


class Rules(Strict):
    monthly: int=Field(ge=0,le=10000000)
    annual: int=Field(ge=0,le=100000000)
    trial: int=Field(ge=0,le=90)
    messages: int=Field(ge=0,le=10000)
    generations: int=Field(ge=0,le=1000)
    routines: int=Field(ge=0,le=50)
    clients: int=Field(ge=0,le=10000)
    trainers: int=Field(ge=0,le=1000)
    features: list[str]
    active: bool


class Grant(Strict):
    tier: Tier
    days: int=Field(ge=0,le=3650)
    revision: int
    password: SecretStr=Field(min_length=12,max_length=128)


def versions(db,tier):
    defaults=[
        (0,0,0,5,1,3,0,0,[]),
        (999,8999,7,100,20,0,0,0,list(FEATURES)[:5]),
        (3999,39999,0,300,60,0,10,1,list(FEATURES)),
    ]
    base=dict(zip(Rules.model_fields,(*defaults[TIERS.index(tier)],True)))
    records=db.scalars(select(Version).where(Version.tier==tier).order_by(Version.revision.desc()))
    return [dict(**v.config,revision=v.revision) for v in records]+[dict(**base,revision=0)]


def lock(db,uid):
    db.scalar(select(User).where(User.id==uid).with_for_update())


def effective(db,uid):
    row=db.get(Membership,uid)
    if not row or (row.expires and row.expires<=datetime.now(UTC)):
        return "Basic"
    if row.source in ("sandbox","stripe_test"):
        from .billing import mode
        try:
            if row.source != mode():
                return "Basic"
        except HTTPException:
            return "Basic"
    return row.tier


def require_feature(db,uid,key):
    lock(db,uid)
    if key not in versions(db,effective(db,uid))[0]["features"]:
        raise HTTPException(403,"Your plan does not include "+FEATURES[key]+".")


def consume(db,uid,kind):
    lock(db,uid)
    cap=versions(db,effective(db,uid))[0][kind]
    day=str(datetime.now(UTC).date())
    row=db.get(Meter,(uid,day,kind))
    if (row.used if row else 0)>=cap:
        raise HTTPException(429,"Daily plan limit reached. Resets at midnight UTC.")
    if row:
        row.used+=1
    else:
        db.add(Meter(user_id=uid,day=day,kind=kind,used=1))


def check_saved(db,training,count):
    lock(db,training.user_id)
    db.refresh(training)
    limit=versions(db,effective(db,training.user_id))[0]["routines"]
    if limit and count>max(limit,len(training.plan.get("saved",[]))):
        raise HTTPException(403,"Saved routine limit reached. Remove a routine or change plan.")


def describe(db,uid):
    row=db.get(Membership,uid)
    return dict(tier=effective(db,uid),source=row.source if row else "default",
                expires=row.expires if row else None,tried=row.tried if row else False,
                revision=row.revision if row else 0)


def routes(api,db_type,current,throttle,hasher):
    def manager(user=Depends(current)):
        if not allows(user,"plans"):
            raise HTTPException(403,"Subscription management required.")
        return user

    @api.get("/membership/anatomy.glb")
    def model(db:db_type,user=Depends(current)):
        from fastapi.responses import FileResponse
        from pathlib import Path
        require_feature(db,user.id,"anatomy")
        asset=Path(__file__).resolve().parents[1]/"ecorche.meshopt.glb"
        if __import__("os").getenv("VERCEL"):
            from fastapi.responses import StreamingResponse
            def chunks():
                with asset.open("rb") as source:
                    yield from iter(lambda:source.read(65536),b"")
            return StreamingResponse(chunks(),media_type="model/gltf-binary")
        return FileResponse(asset,media_type="model/gltf-binary")

    @api.get("/pricing")
    def pricing(db:db_type):
        plans={t:versions(db,t)[0] for t in TIERS}
        return dict(labels=FEATURES,plans={t:p for t,p in plans.items() if p["active"]})

    @api.get("/membership")
    def membership(db:db_type,user=Depends(current)):
        today=str(datetime.now(UTC).date())
        usage={r.kind:r.used for r in db.scalars(select(Meter).where(Meter.user_id==user.id,Meter.day==today))}
        training=db.get(Training,user.id)
        usage["routines"]=len(training.plan.get("saved",[])) if training else 0
        from .billing import Contract
        from .db import settings
        row=db.get(Contract,user.id)
        billing=None
        if row and row.mode==settings.billing_mode and row.state in ("active","past_due","ending","pending"):
            billing=dict(state=row.state,due=row.due,change=(row.options.get("change") or {}).get("tier"))
        return dict(**describe(db,user.id),billing=billing,plans={t:versions(db,t)[0] for t in TIERS},
                    labels=FEATURES,future=FUTURE,usage=usage)

    @api.post("/membership/generate",dependencies=[Depends(throttle)])
    def generate(db:db_type,user=Depends(current)):
        consume(db,user.id,"generations")
        db.commit()
        return {"ok":True}

    @api.post("/membership/trial",dependencies=[Depends(throttle)])
    def trial(db:db_type,user=Depends(current)):
        lock(db,user.id)
        from .billing import managed
        if managed(db,user.id):
            raise HTTPException(409,"An existing billing agreement prevents starting a trial.")
        rule=versions(db,"Premium")[0]
        row=db.get(Membership,user.id)
        if not rule["active"] or not rule["trial"] or (row and row.tried) or effective(db,user.id)!="Basic":
            raise HTTPException(409,"Trial unavailable.")
        if not row:
            row=Membership(user_id=user.id,revision=0)
            db.add(row)
        row.tier="Premium"
        row.source="trial"
        row.tried=True
        row.revision+=1
        row.expires=datetime.now(UTC)+timedelta(days=rule["trial"])
        db.commit()
        return {"ok":True}

    @api.get("/admin/plans")
    def plans(db:db_type,user=Depends(manager)):
        counts=dict(db.execute(select(Membership.tier,func.count()).where(
            (Membership.expires.is_(None))|(Membership.expires>datetime.now(UTC))
        ).group_by(Membership.tier)).all())
        counts["Basic"]=db.scalar(select(func.count(User.id)))-sum(counts.get(t,0) for t in TIERS[1:])
        return dict(counts=counts,history={t:versions(db,t) for t in TIERS},labels=FEATURES,future=FUTURE)

    @api.put("/admin/plans/{tier}")
    def publish(tier:Tier,revision:int,data:Rules,db:db_type,user=Depends(manager)):
        if not allows(user,"roles"):
            raise HTTPException(403,"Only owners can publish plans.")
        if (set(data.features)-FEATURES.keys() or len(set(data.features))!=len(data.features)
            or (tier=="Basic" and (data.monthly or data.annual or not data.active))
            or (tier!="Premium" and data.trial)):
            raise HTTPException(422,"Invalid plan configuration.")
        db.execute(select(func.pg_advisory_xact_lock(510110)))
        if versions(db,tier)[0]["revision"]!=revision:
            raise HTTPException(409,"Plan changed. Refresh before publishing.")
        db.add(Version(tier=tier,revision=revision+1,config=data.model_dump()))
        audit(db,user.id,f"Published {tier} v{revision+1}")
        db.commit()
        return {"ok":True}

    @api.put("/admin/memberships/{uid}",dependencies=[Depends(throttle)])
    def assign(uid:int,data:Grant,db:db_type,user=Depends(manager)):
        if uid==user.id:
            raise HTTPException(403,"Cannot grant your own plan.")
        locked={u.id:u for u in db.scalars(select(User).where(User.id.in_([uid,user.id])).order_by(User.id)
                .with_for_update().execution_options(populate_existing=True))}
        if uid not in locked or user.suspended or not allows(user,"plans") or (locked[uid].role!="user" and not allows(user,"roles")):
            raise HTTPException(403,"Account unavailable.")
        try:
            hasher.verify(user.password_hash,data.password.get_secret_value())
        except VerifyMismatchError:
            raise HTTPException(403,"Confirm your administrator password.")
        from .billing import managed
        if managed(db,uid):
            raise HTTPException(409,"End the billing agreement before granting a plan.")
        if not versions(db,data.tier)[0]["active"]:
            raise HTTPException(409,"Plan is paused.")
        row=db.get(Membership,uid)
        if (row.revision if row else 0)!=data.revision:
            raise HTTPException(409,"Membership changed. Refresh before assigning.")
        if not row:
            row=Membership(user_id=uid,revision=0)
            db.add(row)
        row.tier=data.tier
        row.source="grant" if data.tier!="Basic" else "default"
        row.expires=datetime.now(UTC)+timedelta(days=data.days) if data.days and data.tier!="Basic" else None
        row.revision+=1
        audit(db,user.id,f"Member {uid} · {row.tier} · {row.expires or 'no expiry'}")
        db.commit()
        return {"ok":True}
