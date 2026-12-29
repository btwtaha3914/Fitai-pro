"""Organization access is independent of platform roles. All writes lock the organization."""
from datetime import UTC, datetime, timedelta
from hashlib import sha256
from secrets import token_urlsafe
from typing import Literal
from uuid import uuid4
from fastapi import Depends, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, EmailStr, Field, AwareDatetime
from sqlalchemy import ForeignKey, DateTime, select, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped,mapped_column
from starlette.concurrency import run_in_threadpool
from .db import Base,User,Training,Completion,Exercise
from .subscriptions import effective,versions,lock
from .nutrition import catalog,board_for,FOODS
from .videos import ROOT,inspect_file


class Club(Base):
    __tablename__="clubs"
    id:Mapped[int]=mapped_column(primary_key=True)
    owner:Mapped[int]=mapped_column(ForeignKey("users.id",ondelete="CASCADE"),unique=True)
    brand:Mapped[dict]=mapped_column(JSONB)


class Seat(Base):
    __tablename__="club_seats"
    id:Mapped[int]=mapped_column(primary_key=True)
    club:Mapped[int]=mapped_column(ForeignKey("clubs.id",ondelete="CASCADE"),index=True)
    email:Mapped[str]
    role:Mapped[str]
    member:Mapped[int|None]=mapped_column(ForeignKey("users.id",ondelete="CASCADE"),index=True)
    code:Mapped[str|None]=mapped_column(unique=True)
    expires:Mapped[datetime]=mapped_column(DateTime(timezone=True))
    joined:Mapped[datetime|None]=mapped_column(DateTime(timezone=True))
    share:Mapped[bool]=mapped_column(default=False)
    active:Mapped[bool]=mapped_column(default=True)


class Record(Base):
    __tablename__="club_records"
    id:Mapped[int]=mapped_column(primary_key=True)
    club:Mapped[int]=mapped_column(ForeignKey("clubs.id",ondelete="CASCADE"),index=True)
    seat:Mapped[int|None]=mapped_column(ForeignKey("club_seats.id",ondelete="CASCADE"),index=True)
    author:Mapped[int|None]=mapped_column(ForeignKey("users.id",ondelete="SET NULL"))
    kind:Mapped[str]
    body:Mapped[dict]=mapped_column(JSONB)
    created:Mapped[datetime]=mapped_column(DateTime(timezone=True),server_default=func.now())


class Strict(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)


class Brand(Strict):
    name:str=Field(min_length=2,max_length=60)
    color:str=Field(default="#ff853e",pattern="^#[a-fA-F0-9]{6}$")
    initials:str=Field(default="FT",min_length=1,max_length=4)
    welcome:str=Field(default="",max_length=180)


class Invite(Strict):
    email:EmailStr
    role:Literal["client","trainer","scheduler"]


class Join(Strict):
    code:str=Field(min_length=12,max_length=80)
    share:bool=False


class Entry(Strict):
    kind:Literal["workout","meals","message","note","assessment","check-in","appointment","payment","feedback","video","membership"]
    seats:list[int]=Field(min_length=1,max_length=200)
    text:str=Field(min_length=1,max_length=2000)
    routine:int=Field(default=-1,ge=-1,le=49)
    recipes:list[str]=Field(default_factory=list,max_length=12)
    start:AwareDatetime|None=None
    host:int=Field(default=0,ge=0)
    minutes:int=Field(default=45,ge=5,le=480)
    cents:int=Field(default=0,ge=0,le=100000000)
    video:int|None=None
    second:int=Field(default=0,ge=0,le=86400)


def guard(ok,reason="Workspace access denied.",status=403):
    if not ok:
        raise HTTPException(status,reason)


def now():
    return datetime.now(UTC)


def rules(db,uid):
    if effective(db,uid)!="Business":
        return None
    r=versions(db,"Business")[0]
    return r if "clients" in r["features"] else None


def seats(db,cid):
    return list(db.scalars(select(Seat).where(Seat.club==cid,Seat.active,
        (Seat.member!=None)|(Seat.expires>now())).order_by(Seat.id)))


def scope(db,user,cid,write=False):
    q=select(Club).where(Club.id==cid)
    club=db.scalar(q.with_for_update() if write else q)
    guard(club)
    owner=db.get(User,club.owner)
    r=rules(db,owner.id)
    guard(r and not owner.suspended,"Business access is paused.")
    roster=seats(db,cid)
    me=next((x for x in roster if x.member==user.id),None)
    guard(me or owner.id==user.id)
    return club,r,roster,me,"owner" if owner.id==user.id else me.role


def summary(db,user):
    ids=select(Seat.club).where(Seat.member==user.id,Seat.active)
    clubs=db.scalars(select(Club).where((Club.owner==user.id)|Club.id.in_(ids)))
    return dict(canCreate=bool(rules(db,user.id)),clubs=[dict(id=c.id,name=c.brand["name"],owner=c.owner==user.id) for c in clubs],
        invites=[dict(id=s.id,name=c.brand["name"],role=s.role,expires=s.expires) for s,c in db.execute(
            select(Seat,Club).join(Club,Club.id==Seat.club).where(Seat.active,Seat.member==None,Seat.email==user.email,Seat.expires>now()))])


def visible(role,me,rec):
    if role=="owner":
        return True
    if role=="scheduler":
        return rec.kind=="appointment"
    if role=="trainer":
        return rec.kind!="payment"
    return rec.seat==me.id and rec.kind not in ("note","payment")


def routes(api,db_type,current,throttle):
    @api.get("/business")
    def directory(db:db_type,user=Depends(current)):
        return summary(db,user)

    @api.post("/business")
    def create(data:Brand,db:db_type,user=Depends(current)):
        lock(db,user.id)
        r=rules(db,user.id)
        guard(r,"Business membership required.")
        guard(not db.scalar(select(Club.id).where(Club.owner==user.id)),"You already own a workspace.",409)
        club=Club(owner=user.id,brand=data.model_dump() if "branding" in r["features"] else Brand(name=data.name).model_dump())
        db.add(club)
        db.commit()
        return {"id":club.id}

    @api.post("/business/join",dependencies=[Depends(throttle)])
    def join(data:Join,db:db_type,user=Depends(current)):
        code=sha256(data.code.encode()).hexdigest()
        cid=db.scalar(select(Seat.club).where(Seat.code==code,Seat.email==user.email))
        guard(cid,"Invitation is invalid or expired.")
        club=db.scalar(select(Club).where(Club.id==cid).with_for_update())
        r=rules(db,club.owner)
        guard(r and not db.get(User,club.owner).suspended)
        roster=seats(db,cid)
        seat=next((x for x in roster if x.code==code and x.email==user.email and not x.member),None)
        guard(seat and not any(x.member==user.id for x in roster))
        client=seat.role=="client"
        guard(sum((x.role=="client")==client and x.member is not None for x in roster)<r["clients" if client else "trainers"],"No seats available.",409)
        seat.member=user.id
        seat.joined=now()
        seat.code=None
        seat.share=client and data.share
        db.commit()
        return {"id":cid}

    @api.put("/business/{cid}/brand")
    def brand(cid:int,data:Brand,db:db_type,user=Depends(current)):
        c,r,_,_,role=scope(db,user,cid,True)
        guard(role=="owner" and "branding" in r["features"])
        c.brand=data.model_dump()
        db.commit()
        return {"saved":True}

    @api.post("/business/{cid}/invite",dependencies=[Depends(throttle)])
    def invite(cid:int,data:Invite,db:db_type,user=Depends(current)):
        c,r,roster,_,role=scope(db,user,cid,True)
        guard(role=="owner")
        email=data.email.lower()
        guard(email!=user.email and not any(x.email==email for x in roster),"Already invited or on your team.",409)
        client=data.role=="client"
        guard(sum((x.role=="client")==client for x in roster)<r["clients" if client else "trainers"],"Seat limit reached. Cancel unused invitations.",409)
        token=token_urlsafe(18)
        db.add(Seat(club=cid,email=email,role=data.role,code=sha256(token.encode()).hexdigest(),expires=now()+timedelta(days=7)))
        db.commit()
        return {"code":token}

    @api.put("/business/{cid}/seat/{sid}")
    def manage(cid:int,sid:int,action:Literal["remove","share","private","trainer","scheduler"],db:db_type,user=Depends(current)):
        c=db.scalar(select(Club).where(Club.id==cid).with_for_update())
        s=db.scalar(select(Seat).where(Seat.id==sid).with_for_update())
        guard(c and s and s.club==cid and s.active)
        if action=="remove":
            guard(c.owner==user.id or s.member==user.id or (not s.member and user.email==s.email))
            if s.member and s.role=="client":
                # End future bookings when the client leaves.
                for row in db.scalars(select(Record).where(Record.seat==sid,Record.kind=="appointment")):
                    if row.body.get("status")=="Scheduled":
                        row.body=dict(row.body,status="Cancelled")
            s.active=False
            s.code=None
            s.share=False
        elif action in ("share","private"):
            guard(s.member==user.id and s.role=="client")
            s.share=action=="share"
        else:
            guard(c.owner==user.id and s.role!="client" and s.member and rules(db,user.id))
            s.role=action
        db.commit()
        return {"saved":True}

    @api.get("/business/{cid}")
    def dashboard(cid:int,db:db_type,user=Depends(current)):
        c,r,roster,me,role=scope(db,user,cid)
        client=role=="client"
        team=role in ("owner","trainer")
        people=[]
        for s in roster:
            if (client and s.id!=me.id) or (role!="owner" and not s.member):
                continue
            u=db.get(User,s.member) if s.member else None
            stats=None
            if (team or client) and s.share and u:
                sessions=db.execute(select(Completion.seconds,Completion.finished).where(Completion.user_id==s.member,
                    Completion.finished>=max(s.joined,now()-timedelta(days=30)))).all()
                stats=dict(sessions=len(sessions),minutes=round(sum(t for t,_ in sessions)/60),days=len({d.date() for _,d in sessions}))
            people.append(dict(id=s.id,name=u.name if u else "Invitation",email=s.email if role=="owner" else "",
                role=s.role,pending=not u,share=s.share if role!="scheduler" else False,stats=stats,expires=s.expires if not u else None))
        ids={s.id for s in roster}
        staff={s.id:db.get(User,s.member).name for s in roster if s.role=="trainer" and s.member}
        staff[0]=db.get(User,c.owner).name
        records=[]
        for item in db.scalars(select(Record).where(Record.club==cid).order_by(Record.id.desc())):
            if not visible(role,me,item) or (item.seat and item.seat not in ids and item.kind!="payment"):
                continue
            body={k:v for k,v in item.body.items() if k not in ("file","batch")}
            if item.kind=="appointment":
                body["hostName"]=staff.get(body.get("host",0),"Former trainer")
            if item.kind=="video" and "uploads" not in r["features"]:
                continue
            author=db.get(User,item.author) if item.author else None
            records.append(dict(id=item.id,seat=item.seat,kind=item.kind,created=item.created,author=author.name if author else "Former member",
                mine=item.author==user.id,**body))
        return dict(brand=c.brand if "branding" in r["features"] else Brand(name=c.brand["name"]).model_dump(),role=role,
            selfSeat=me.id if me else None,people=people,records=records,clients=r["clients"],trainers=r["trainers"],features=r["features"],
            recipes=[dict(key=k,title=v["title"],slot=v["slot"]) for k,v in catalog(db).items() if v["published"]] if team else [])

    @api.post("/business/{cid}/records")
    def add(cid:int,data:Entry,db:db_type,user=Depends(current)):
        from .library import check_moves
        from .main import Routine
        c,r,roster,me,role=scope(db,user,cid,True)
        k=data.kind
        permitted={"owner":{"payment","membership"},"trainer":set(),"scheduler":{"appointment"},"client":{"message","check-in","feedback"}}
        guard(k in permitted[role] or (role in ("owner","trainer") and k in ("workout","meals","note","assessment","message","appointment","video","feedback")))
        targets=[x for x in roster if x.id in data.seats and x.role=="client" and x.member]
        guard(len(targets)==len(data.seats) and (role!="client" or targets==[me]))
        body=dict(text=data.text)
        if k=="workout":
            training=db.get(Training,user.id)
            guard(training,"Build a routine first.",422)
            saved=training.plan.get("saved",[])
            guard(data.routine<len(saved),"Routine unavailable.",422)
            routine=Routine(**({a:b for a,b in training.plan.items() if a in ("name","moves")} if data.routine<0 else saved[data.routine]))
            guard(routine.moves,"Build a routine first.",422)
            check_moves(db,routine)
            body["routine"]=routine.model_dump(exclude_none=True,exclude={"date"})
        if k=="meals":
            recipes=catalog(db)
            guard(data.recipes and all(key in recipes and recipes[key]["published"] for key in data.recipes),"Select published recipes.",422)
            for s in targets:
                board=board_for(db,db.get(User,s.member))
                guard(all(board.permits(recipes[key]) for key in data.recipes),"A selection conflicts with client food filters.",422)
            body["meals"]=[dict(title=recipes[key]["title"],slot=recipes[key]["slot"],steps=recipes[key]["steps"],
                ingredients=[str(i["grams"])+" g "+FOODS[i["id"]]["name"] for i in recipes[key]["ingredients"]]) for key in data.recipes]
        if k=="appointment":
            guard(data.start,"Choose a date.",422)
            host=me.id if role=="trainer" else data.host
            guard(not host or any(x.id==host and x.role=="trainer" and x.member for x in roster),"Choose an active coach.",422)
            end=data.start+timedelta(minutes=data.minutes)
            for existing in db.scalars(select(Record).where(Record.club==cid,Record.kind=="appointment")):
                if existing.body.get("status")=="Cancelled" or existing.seat not in [x.id for x in roster]:
                    continue
                t=datetime.fromisoformat(existing.body["start"])
                if t<end and t+timedelta(minutes=existing.body["minutes"])>data.start:
                    guard(existing.seat not in data.seats and existing.body.get("host",0)!=host,"Time overlaps an existing booking.",409)
            body.update(host=host,start=data.start.isoformat(),minutes=data.minutes,status="Scheduled",batch=uuid4().hex,group=len(targets)>1)
        if k=="membership":
            guard(data.text in ("Active","Paused","Ended"),"Choose a membership status.",422)
        if k=="payment":
            guard(data.cents>0 and len(targets)==1,"Enter an amount for one client.",422)
            body["cents"]=data.cents
        if k=="video" or (k=="feedback" and data.video):
            guard("uploads" in r["features"])
            clip=db.get(Record,data.video) if data.video else None
            guard(clip and clip.club==cid and clip.kind=="video" and not clip.body.get("archived"))
            if k=="video":
                guard(not clip.seat)
                body["file"]=clip.body["file"]
            else:
                guard(len(targets)==1 and clip.seat==targets[0].id)
                body.update(second=data.second,video=data.video)
        for target in targets:
            db.add(Record(club=cid,seat=target.id,kind=k,author=user.id,body=body))
        db.commit()
        return {"saved":len(targets)}

    @api.put("/business/{cid}/records/{rid}")
    def status(cid:int,rid:int,action:Literal["Attended","Absent","Cancelled","Complete","Scheduled","Archive","Void"],db:db_type,user=Depends(current)):
        c,r,roster,me,role=scope(db,user,cid,True)
        item=db.get(Record,rid)
        guard(item and item.club==cid)
        if item.kind=="appointment":
            guard((role!="client" and action in ("Attended","Absent","Cancelled","Scheduled")) or
                  (role=="client" and item.seat==me.id and action=="Cancelled"))
            guard(item.body.get("status")!="Cancelled","Cancelled bookings cannot be reopened.",409)
        elif item.kind=="payment":
            guard(role=="owner" and action=="Void")
        elif item.kind=="video":
            guard(action=="Archive" and (role=="owner" or item.author==user.id))
            guard(role!="scheduler")
            if not item.seat:
                for copy in db.scalars(select(Record).where(Record.club==cid,Record.kind=="video")):
                    if copy.body.get("file")==item.body["file"]:
                        copy.body=dict(copy.body,archived=True,status="Archive")
            item.body=dict(item.body,archived=True)
        else:
            guard(item.kind in ("workout","meals") and action=="Complete" and role=="client" and item.seat==me.id)
        item.body=dict(item.body,status=action)
        db.commit()
        return {"saved":True}

    @api.post("/business/{cid}/clips")
    async def upload(cid:int,title:str,request:Request,db:db_type,user=Depends(current)):
        if __import__("os").getenv("VERCEL"):
            raise HTTPException(503,"New uploads require persistent media storage. Use a video link instead.")
        guard(0<len(title.strip())<=120,"Enter a clip name.",422)
        _,r,_,me,role=scope(db,user,cid)
        guard("uploads" in r["features"] and role!="scheduler")
        folder=ROOT/"clubs"
        folder.mkdir(exist_ok=True,parents=True)
        path=folder/uuid4().hex
        try:
            with path.open("xb") as dest:
                async for chunk in request.stream():
                    if dest.tell()+len(chunk)>80*1024*1024:
                        raise HTTPException(413,"Maximum upload is 80 MB.")
                    dest.write(chunk)
            await run_in_threadpool(inspect_file,path)
            db.expire_all()
            _,r,_,me,role=scope(db,user,cid,True)
            guard("uploads" in r["features"] and role!="scheduler")
            db.add(Record(club=cid,seat=me.id if role=="client" else None,kind="video",author=user.id,body=dict(text=title,file=path.name)))
            db.commit()
        except BaseException:
            path.unlink(missing_ok=True)
            raise
        return {"saved":True}

    @api.get("/business/{cid}/clips/{rid}")
    def clip(cid:int,rid:int,db:db_type,user=Depends(current)):
        _,r,_,me,role=scope(db,user,cid)
        item=db.get(Record,rid)
        guard(not item or not item.seat or db.get(Seat,item.seat).active)
        guard("uploads" in r["features"] and item and item.club==cid and item.kind=="video" and visible(role,me,item) and not item.body.get("archived"))
        path=ROOT/"clubs"/item.body["file"]
        guard(path.is_file(),"Clip unavailable.",404)
        with path.open("rb") as f:
            webm=f.read(4)==bytes.fromhex("1a45dfa3")
        return FileResponse(path,media_type="video/webm" if webm else "video/mp4")
