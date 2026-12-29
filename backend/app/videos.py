"""Versioned exercise media. Public embeds stay public. Uploaded files never live in public/."""
from datetime import datetime
from pathlib import Path
from typing import Literal
from uuid import uuid4
from fastapi import Depends, HTTPException, Request
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import ForeignKey, DateTime, select, func
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.dialects.postgresql import JSONB, insert
from .db import Base, Exercise, User, Login, audit
from .permissions import allows
from .subscriptions import Tier, effective, versions

ROOT=Path(__file__).resolve().parents[1]/".media"
PUBLIC=ROOT.parents[1]/"frontend"/"public"
if __import__("os").getenv("VERCEL"):
    PUBLIC=ROOT.parents[1]/"public"


class Edition(Base):
    __tablename__="video_editions"
    exercise:Mapped[int]=mapped_column(ForeignKey("exercises.id",ondelete="CASCADE"),primary_key=True)
    revision:Mapped[int]=mapped_column(primary_key=True)
    clips:Mapped[list]=mapped_column(JSONB)
    created:Mapped[datetime]=mapped_column(DateTime(timezone=True),server_default=func.now())


class Counts(Base):
    __tablename__="video_counts"
    exercise:Mapped[int]=mapped_column(ForeignKey("exercises.id",ondelete="CASCADE"),primary_key=True)
    key:Mapped[str]=mapped_column(primary_key=True)
    plays:Mapped[int]=mapped_column(default=0)
    errors:Mapped[int]=mapped_column(default=0)
    ends:Mapped[int]=mapped_column(default=0)


class Strict(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)


class Cue(Strict):
    start:float=Field(ge=0,le=86400)
    end:float=Field(gt=0,le=86400)
    text:str=Field(min_length=1,max_length=250)


class Clip(Strict):
    key:str=Field(pattern=r"^(original|[a-f0-9]{32})$")
    title:str=Field(min_length=1,max_length=500)
    creator:str=Field(min_length=1,max_length=200)
    rights:str=Field(min_length=1,max_length=400)
    kind:Literal["Standard","HD","Front","Side","Rear","Mistakes","Anatomy","Tutorial","Variation","Trainer"]
    tier:Tier
    status:Literal["Published","Draft","Archived"]
    review:Literal["Unverified","Exact","Related","Needs review"]
    preferred:bool=False
    source:Literal["YouTube","Local","Animation","Upload"]
    code:str=Field(max_length=120)
    cues:list[Cue]=Field(default_factory=list,max_length=250)
    thumb:float=Field(default=0,ge=0,le=86400)
    notes:str=Field(default="",max_length=500)


class Change(Strict):
    exercise:int
    revision:int
    clips:list[Clip]=Field(min_length=1,max_length=50)


def original(e):
    d=e.details
    source="Animation" if d["animation"] else "Local" if d["local"] else "YouTube"
    return dict(key="original",title=d["title"] or e.name,creator=d["channel"] or "FitAI",
        rights="Catalog source · see attribution",kind="Standard",tier="Basic",status="Published",
        review="Needs review" if e.id in (683,866) else "Unverified",preferred=True,
        source=source,code=d["local"] or d["youtube"],cues=[],thumb=0,notes=d["note"])


def initial(e):
    first=original(e)
    if first["source"]=="Animation" and e.details["youtube"]:
        related=dict(first,key="00000000000000000000000000000866",source="YouTube",
                     preferred=False,kind="Tutorial",review="Related")
        first.update(title=e.name+" · Animated illustration",creator="FitAI",kind="Anatomy",
                     notes="Illustration of the catalog sequence. Instructor review pending.")
        return [first,related]
    return [first]


def local_file(c):
    if c["source"]=="Upload":
        return ROOT/c["code"]
    if c["source"]=="Animation":
        return PUBLIC/"spinal-stretch.webm"
    if c["source"]=="Local":
        return PUBLIC/"demos"/(c["code"]+".mp4")


def thumbnail(c):
    if __import__("os").getenv("VERCEL"):
        raise HTTPException(404,"No generated thumbnail.")
    import av
    from fractions import Fraction
    path=local_file(c)
    if not path or not path.is_file():
        raise HTTPException(404,"Video missing.")
    cache=ROOT/"frames"
    cache.mkdir(exist_ok=True,parents=True)
    target=cache/(path.name+"-"+str(c["thumb"])+".jpg")
    if target.exists():
        return target
    try:
        with av.open(str(path),options={"protocol_whitelist":"file","enable_drefs":"0"}) as file:
            stream=file.streams.video[0]
            if c["thumb"]:
                file.seek(int(c["thumb"]*av.time_base))
            for frame in file.decode(stream):
                if (frame.time or 0)+0.05>=c["thumb"]:
                    break
            else:
                raise ValueError()
            encoder=av.CodecContext.create("mjpeg","w")
            encoder.width=480
            encoder.height=max(2,min(640,round(240*frame.height/frame.width)*2))
            encoder.pix_fmt="yuvj420p"
            encoder.time_base=Fraction(1,25)
            out=frame.reformat(width=encoder.width,height=encoder.height,format=encoder.pix_fmt)
            out.pts=0
            jpeg=b"".join(bytes(p) for p in encoder.encode(out)+encoder.encode(None))
            if not jpeg:
                raise ValueError()
            tmp=cache/uuid4().hex
            tmp.write_bytes(jpeg)
            tmp.replace(target)
        return target
    except (ValueError,IndexError,av.FFmpegError) as error:
        raise HTTPException(422,"Choose a preview time inside the clip.") from error


def latest(db,e):
    row=db.scalar(select(Edition).where(Edition.exercise==e.id).order_by(Edition.revision.desc()).limit(1))
    return (row.revision,row.clips) if row else (0,initial(e))


def allowed(c,tier,features):
    return c["tier"]=="Basic" or ("videos" in features and (c["tier"]=="Premium" or tier=="Business"))


def public_clip(c,access):
    result={k:c[k] for k in ("key","title","kind","tier","preferred","review","source","creator")}
    if access:
        result.update(code=c["code"] if c["source"]!="Upload" else "",cues=c["cues"],thumb=c["thumb"],notes=c["notes"])
    return dict(**result,locked=not access)


def validate(e,clips):
    import re
    if len({c.key for c in clips})!=len(clips):
        raise HTTPException(422,"Duplicate video key.")
    defaults=set()
    for c in clips:
        if c.source=="Upload":
            if not re.fullmatch("[0-9a-f]{32}",c.code) or not (ROOT/c.code).is_file():
                raise HTTPException(422,"Upload a valid video first.")
        elif c.tier!="Basic":
            raise HTTPException(422,"Paid access requires a private upload.")
        elif c.source=="YouTube":
            if not re.fullmatch("[a-zA-Z0-9_-]{11}",c.code):
                raise HTTPException(422,"Enter the 11-character YouTube ID.")
        elif (c.source,c.code)!=(original(e)["source"],original(e)["code"]):
            raise HTTPException(422,"Unknown catalog file.")
        if c.source=="Upload" or (c.thumb and c.source!="YouTube"):
            thumbnail(c.model_dump())
        if any(x.end<=x.start for x in c.cues):
            raise HTTPException(422,"Each caption needs an end after its start.")
        if c.preferred and c.status=="Published":
            if c.tier in defaults:
                raise HTTPException(422,"Choose only one default per plan.")
            defaults.add(c.tier)
    if not any(c.tier=="Basic" and c.status=="Published" for c in clips):
        raise HTTPException(422,"Keep at least one published Basic demonstration.")


def routes(api,db_type,current,digest,cookie):
    def staff(user=Depends(current)):
        if not allows(user,"videos"):
            raise HTTPException(403,"Video management permission required.")
        return user

    def viewer(request:Request,db:db_type):
        token=request.cookies.get(cookie)
        if token:
            return db.scalar(select(User).join(Login).where(Login.digest==digest(token),Login.expires>func.now(),~User.suspended))

    def exercise(db,eid):
        e=db.get(Exercise,eid)
        if not e or e.archived:
            raise HTTPException(404,"Exercise unavailable.")
        return e

    def access(db,user,preview=None):
        tier=preview or (effective(db,user.id) if user else "Basic")
        return tier,versions(db,tier)[0]["features"] if user else []

    @api.get("/videos/{eid}")
    def listing(eid:int,db:db_type,user=Depends(viewer),preview:Tier|None=None):
        if preview and (not user or not allows(user,"videos")):
            raise HTTPException(403,"Preview unavailable.")
        tier,features=access(db,user,preview)
        revision,clips=latest(db,exercise(db,eid))
        rows=[public_clip(c,allowed(c,tier,features)) for c in clips if c["status"]=="Published"]
        rows.sort(key=lambda c:(c["locked"],not c["preferred"],c["tier"]!=tier,c["tier"]=="Basic"))
        return dict(revision=revision,clips=rows)

    def resolve(db,eid,key,user,admin=False):
        _,clips=latest(db,exercise(db,eid))
        c=next((c for c in clips if c["key"]==key),None)
        if not c or (not admin and c["status"]!="Published"):
            raise HTTPException(404,"Video unavailable.")
        if not admin and not allowed(c,*access(db,user)):
            raise HTTPException(403,"Plan upgrade required.")
        return c

    @api.get("/videos/{eid}/{key}/file")
    def playback(eid:int,key:str,db:db_type,user=Depends(viewer),manage:bool=False):
        if manage and (not user or not allows(user,"videos")):
            raise HTTPException(403,"Staff only.")
        c=resolve(db,eid,key,user,manage)
        if c["source"]!="Upload":
            raise HTTPException(404,"No upload.")
        path=ROOT/c["code"]
        if not path.is_file():
            raise HTTPException(404,"File missing.")
        with path.open("rb") as f:
            webm=f.read(4)==bytes.fromhex("1a45dfa3")
        return FileResponse(path,media_type="video/webm" if webm else "video/mp4")

    @api.get("/videos/{eid}/{key}/poster")
    def poster(eid:int,key:str,db:db_type,user=Depends(viewer),manage:bool=False):
        if manage and (not user or not allows(user,"videos")):
            raise HTTPException(403,"Staff only.")
        return FileResponse(thumbnail(resolve(db,eid,key,user,manage)),media_type="image/jpeg")

    @api.put("/admin/videos/{eid}/{key}/resolve")
    def clear(eid:int,key:str,db:db_type,user=Depends(staff)):
        resolve(db,eid,key,user,True)
        row=db.get(Counts,(eid,key),with_for_update=True)
        if row:
            row.errors=0
            audit(db,user.id,f"Playback issue resolved · exercise {eid} · {key}")
            db.commit()
        return {"ok":True}

    @api.post("/videos/{eid}/{key}/event")
    def event(eid:int,key:str,kind:Literal["plays","errors","ends"],db:db_type,user=Depends(viewer)):
        resolve(db,eid,key,user)
        db.execute(insert(Counts).values(exercise=eid,key=key,**{kind:1}).on_conflict_do_update(
            index_elements=["exercise","key"],set_={kind:getattr(Counts,kind)+1}))
        db.commit()
        return Response(status_code=204)

    @api.get("/admin/videos")
    def library(db:db_type,user=Depends(staff)):
        current_rows={r.exercise:r for r in db.scalars(select(Edition).distinct(Edition.exercise)
            .order_by(Edition.exercise,Edition.revision.desc()))}
        stats={(r.exercise,r.key):dict(plays=r.plays,ends=r.ends,errors=r.errors) for r in db.scalars(select(Counts))}
        result=[]
        for e in db.scalars(select(Exercise).where(~Exercise.archived).order_by(Exercise.id)):
            row=current_rows.get(e.id)
            clips=row.clips if row else initial(e)
            metrics={}
            for c in clips:
                path={"Upload":ROOT/c["code"],"Animation":PUBLIC/"spinal-stretch.webm",
                      "Local":PUBLIC/"demos"/(c["code"]+".mp4")}.get(c["source"])
                metrics[c["key"]]=dict(**stats.get((e.id,c["key"]),{}),missing=bool(path and not path.is_file()))
            result.append(dict(exercise=e.id,name=e.name,muscle=e.primary,clips=clips,
                revision=row.revision if row else 0,metrics=metrics))
        return result

    @api.get("/admin/videos/{eid}/history")
    def history(eid:int,db:db_type,user=Depends(staff)):
        e=exercise(db,eid)
        return [dict(revision=r.revision,clips=r.clips,created=r.created) for r in db.scalars(
            select(Edition).where(Edition.exercise==eid).order_by(Edition.revision.desc()))]+[
            dict(revision=0,clips=initial(e),created=None)]

    @api.put("/admin/videos")
    def publish(changes:list[Change],db:db_type,user=Depends(staff)):
        if not 1<=len(changes)<=100 or len({x.exercise for x in changes})!=len(changes):
            raise HTTPException(422,"Submit 1–100 distinct exercises.")
        for x in sorted(changes,key=lambda x:x.exercise):
            e=db.scalar(select(Exercise).where(Exercise.id==x.exercise,~Exercise.archived).with_for_update())
            if not e or latest(db,e)[0]!=x.revision:
                raise HTTPException(409,"Library changed. Refresh and retry.")
            validate(e,x.clips)
            db.add(Edition(exercise=e.id,revision=x.revision+1,clips=[c.model_dump() for c in x.clips]))
            audit(db,user.id,f"Video library · exercise {e.id} · v{x.revision+1}")
        db.commit()
        return {"saved":len(changes)}

    @api.post("/admin/video-upload")
    async def upload(request:Request,user=Depends(staff)):
        if __import__("os").getenv("VERCEL"):
            raise HTTPException(503,"New uploads require persistent media storage. Use a video link instead.")
        from starlette.concurrency import run_in_threadpool
        limit=80*1024*1024
        ROOT.mkdir(exist_ok=True)
        path=ROOT/uuid4().hex
        try:
            with path.open("xb") as dest:
                async for part in request.stream():
                    if dest.tell()+len(part)>limit:
                        raise HTTPException(413,"Maximum upload is 80 MB.")
                    dest.write(part)
            await run_in_threadpool(inspect_file,path)
            return {"code":path.name}
        except BaseException:
            path.unlink(missing_ok=True)
            raise


def inspect_file(path):
    import av
    try:
        with path.open("rb") as f:
            magic=f.read(12)
        webm=magic[:4]==bytes.fromhex("1a45dfa3")
        if not webm and magic[4:8]!=b"ftyp":
            raise ValueError()
        with av.open(str(path),format="webm" if webm else "mp4",options={"protocol_whitelist":"file","enable_drefs":"0"}) as media:
            stream=media.streams.video[0]
            if stream.codec_context.name not in (("vp8","vp9","av1") if webm else ("h264","av1")):
                raise ValueError()
            if not 0<stream.width*stream.height<=4096*2160:
                raise ValueError()
            next(media.decode(stream))
    except (ValueError,IndexError,StopIteration,av.FFmpegError) as error:
        raise HTTPException(422,"Use a playable MP4 (H.264) or WebM (VP8/VP9) up to 4K.") from error
