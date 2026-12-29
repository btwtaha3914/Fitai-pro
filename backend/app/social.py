"""Private performance data and member-only community."""
from datetime import date, datetime, timezone, timedelta
from typing import Literal
from .permissions import allows
from fastapi import Depends, HTTPException, Request, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, delete, update, func
from sqlalchemy.dialects.postgresql import insert
from .db import controls, audit, Measurement, Entry, Like, Report, Completion, User, Exercise, Training
from . import coach


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Metric(Strict):
    day: date
    metric: Literal["Weight","Waist","Chest","Hips","Upper arm","Thigh"]
    value: float = Field(gt=0, le=2000, allow_inf_nan=False)


class Post(Strict):
    content: str = Field(min_length=1,max_length=600,pattern=r"\S")
    parent: int | None = Field(default=None,gt=0)
    badge: str | None = Field(default=None,max_length=40)


class Flag(Strict):
    reason: Literal["Spam","Harassment","Unsafe advice","Privacy","Other"]


class Decision(Strict):
    action: Literal["hide","restore","dismiss"]


def sessions(db, uid):
    return list(db.scalars(select(Completion).where(Completion.user_id==uid).order_by(Completion.finished,Completion.id)))


def achievements(rows):
    totals = {"sessions":0,"sets":0,"minutes":0,"exercises":0}
    badges = [
        ("First finish","sessions",1),("Finding rhythm","sessions",5),
        ("Ten strong","sessions",10),("Quarter century","sessions",25),
        ("Set builder","sets",50),("Triple digits","sets",100),
        ("One hour","minutes",60),("Five hours","minutes",300),
        ("Explorer","exercises",10)]
    earned = {}
    seconds = 0
    unique = set()
    for row in rows:
        totals["sessions"]+=1
        seconds+=row.seconds
        totals["minutes"]=seconds//60
        for m in row.plan["moves"]:
            unique.add(m["id"])
            totals["sets"]+=m["sets"]
        totals["exercises"]=len(unique)
        for title,key,goal in badges:
            if totals[key]>=goal:
                earned.setdefault(title,row.finished)
    return [dict(title=title,metric=key,target=goal,value=totals[key],earned=earned.get(title)) for title,key,goal in badges]


def routes(api,db_type,current,throttle):
    def admin(user:User=Depends(current)):
        if not allows(user,"moderation"):
            raise HTTPException(403,"Moderator access required.")
        return user

    @api.get("/progress")
    def progress(db:db_type, user:User=Depends(current)):
        rows=sessions(db,user.id)
        measures=db.scalars(select(Measurement).where(Measurement.user_id==user.id).order_by(Measurement.day.desc()))
        return dict(history=[dict(id=r.id,finished=r.finished,seconds=r.seconds,plan=r.plan) for r in reversed(rows)],
                    badges=achievements(rows),
                    measurements=[dict(id=r.id,day=r.day,metric=r.metric,value=r.value) for r in measures])

    @api.get("/progress/summary")
    def summary(db:db_type, today:date, user:User=Depends(current), offset:int=Query(0,ge=-840,le=840)):
        from .subscriptions import require_feature
        require_feature(db,user.id,"reports")
        # Select goal-relevant facts locally. Only verified log totals become text.
        zone=timezone(timedelta(minutes=-offset))
        start=datetime.combine(today-timedelta(days=13), datetime.min.time(), tzinfo=zone)
        rows=db.scalars(select(Completion).where(Completion.user_id==user.id,
            Completion.finished>=start, Completion.finished<start+timedelta(days=14)))
        windows=[[],[]]
        for row in rows:
            age=(today-row.finished.astimezone(zone).date()).days
            windows[age//7].append(row)
        profile=db.get(Training,user.id)
        goal=" ".join([profile.goal,*(profile.preferences or {}).get("goals",[])]) if profile else ""
        model=coach.provider()
        def aggregate(group):
            moves=[m for row in group for m in row.plan["moves"]]
            return (len(group), len({r.finished.astimezone(zone).date() for r in group}),
                    sum(r.seconds for r in group),sum(m["sets"] for m in moves))
        current_week,prior=map(aggregate,windows)
        count,days,seconds,sets=current_week
        def plural(n,word):
            return f"{n} {word}" + ("" if n==1 else "s")
        if not count:
            text="No sessions recorded in the last seven days. "
            text+=f"The previous seven days had {plural(prior[0],'session')}. " if prior[0] else ""
            text+="Complete a live workout to start a new comparison."
        else:
            text=f"You recorded {plural(count,'workout')} across {plural(days,'day')} in the last seven days. "
            text+=f"Your log shows {plural(sets,'set')} in {seconds//60}m {seconds%60}s. "
            text+=f"The previous seven days had {plural(prior[0],'workout')}, {plural(prior[3],'set')} and {prior[2]//60}m {prior[2]%60}s."
            facts=[("Consistency and weekly training frequency",f"Active days changed from {prior[1]} to {days}. Your weekly target is {profile.days if profile else 3} days."),
                   ("Endurance and training duration",f"Total training time changed by {(seconds-prior[2])/60:+.1f} minutes. This includes logged rests."),
                   ("Strength training volume",f"Your set count changed by {sets-prior[3]:+}. Compare the same movement at similar reps to interpret changes in load.")]
            groups=[]
            for group in windows:
                best={}
                for session in group:
                    for m in session.plan["moves"]:
                        if m.get("unit")=="seconds":
                            k=(m["id"],"hold")
                            best[k]=max(best.get(k,0),m["reps"])
                        elif m.get("kg") is not None:
                            k=(m["id"],m["reps"])
                            best[k]=max(best.get(k,0),m["kg"])
                groups.append(best)
            for k in sorted(groups[0].keys() & groups[1].keys(),key=str)[:8]:
                exercise=db.get(Exercise,k[0])
                if not exercise:
                    continue
                v,w=groups[1][k],groups[0][k]
                if k[1]=="hold":
                    facts.append(("Endurance timed exercise hold",f"{exercise.name} · Your longest logged set went from {v}s to {w}s."))
                else:
                    facts.append(("Strength weight lifting at comparable repetitions",f"{exercise.name} · At {k[1]} reps, your heaviest set went from {v:g} kg to {w:g} kg."))
            if model:
                vectors=model.encode([goal.strip() or "Workout consistency",*[k for k,_ in facts]])
                scores=vectors[1:]@vectors[0]
                order=sorted(range(len(facts)),key=lambda i:float(scores[i])+(0.25 if i>=3 else 0),reverse=True)
            else:
                order=list(range(len(facts)))
            text+="\n"+" ".join(facts[i][1] for i in order[:2])
        return {"text":text,"model":"MiniLM" if model else "Local rules"}

    @api.put("/measurements")
    def measure(body:Metric, db:db_type, user:User=Depends(current)):
        db.execute(insert(Measurement).values(user_id=user.id,**body.model_dump()).on_conflict_do_update(
            constraint="one_metric_per_day",set_={"value":body.value}))
        db.commit()
        return {"saved":True}

    @api.delete("/measurements/{mid}")
    def erase(mid:int,db:db_type,user:User=Depends(current)):
        db.execute(delete(Measurement).where(Measurement.id==mid,Measurement.user_id==user.id))
        db.commit()
        return {"removed":True}

    def visible(db,eid):
        entry=db.get(Entry,eid)
        if not entry or entry.hidden or (entry.parent and db.get(Entry,entry.parent).hidden):
            raise HTTPException(404,"This post is unavailable.")
        return entry

    def describe(entry,user):
        return dict(id=entry.id,author=f"Member {entry.user_id:04}",mine=user.id==entry.user_id,
                    content=entry.content,created=entry.created,badge=entry.badge,parent=entry.parent)

    @api.get("/community")
    def feed(db:db_type, before:int | None=None, mode:Literal["Latest","Mine","Achievements"]="Latest", user:User=Depends(current)):
        q=select(Entry).where(Entry.parent.is_(None),~Entry.hidden)
        if mode=="Mine":
            q=q.where(Entry.user_id==user.id)
        if mode=="Achievements":
            q=q.where(Entry.badge.is_not(None))
        if before:
            q=q.where(Entry.id<before)
        rows=list(db.scalars(q.order_by(Entry.id.desc()).limit(21)))
        posts={e.id:dict(**describe(e,user),likes=0,liked=False,comments=[]) for e in rows[:20]}
        if posts:
            for eid,count,mine in db.execute(select(Like.entry,func.count(),func.bool_or(Like.user_id==user.id)).where(
                    Like.entry.in_(posts.keys())).group_by(Like.entry)):
                posts[eid].update(likes=count,liked=mine)
            for e in db.scalars(select(Entry).where(Entry.parent.in_(posts.keys()),~Entry.hidden).order_by(Entry.id)):
                posts[e.parent]["comments"].append(describe(e,user))
        # The activity panel includes only visible discussions.
        root=select(Entry.id).where(Entry.parent.is_(None),~Entry.hidden)
        activity=db.scalars(select(Entry).where(~Entry.hidden,Entry.parent.in_(root)).order_by(Entry.id.desc()).limit(5))
        return dict(posts=list(posts.values()),more=len(rows)>20,admin=allows(user,"moderation"),
                    activity=[describe(e,user) for e in activity],
                    alias=f"Member {user.id:04}",
                    awards=[a["title"] for a in achievements(sessions(db,user.id)) if a["earned"]])

    @api.post("/community",status_code=201)
    def publish(body:Post,request:Request,db:db_type,user:User=Depends(current)):
        throttle(request)
        if not controls(db)["posting"]:
            raise HTTPException(403,"Posting is paused by an administrator.")
        if body.parent and (visible(db,body.parent).parent or body.badge):
            raise HTTPException(422,"Reply directly to a post.")
        if body.badge is not None and not any(a["title"]==body.badge and a["earned"] for a in achievements(sessions(db,user.id))):
            raise HTTPException(422,"Choose one of your earned badges.")
        entry=Entry(user_id=user.id,**body.model_dump())
        db.add(entry)
        db.commit()
        return describe(entry,user)

    @api.delete("/community/{eid}")
    def remove(eid:int,db:db_type,user:User=Depends(current)):
        result=db.execute(delete(Entry).where(Entry.id==eid,Entry.user_id==user.id))
        if not result.rowcount:
            raise HTTPException(404,"Entry unavailable.")
        db.commit()
        return {"removed":True}

    @api.put("/community/{eid}/like")
    def like(eid:int,active:bool,request:Request,db:db_type,user:User=Depends(current)):
        throttle(request)
        if visible(db,eid).parent:
            raise HTTPException(422,"Choose a post.")
        if active:
            db.execute(insert(Like).values(entry=eid,user_id=user.id).on_conflict_do_nothing())
        else:
            db.execute(delete(Like).where(Like.entry==eid,Like.user_id==user.id))
        db.commit()
        return {"liked":active}

    @api.post("/community/{eid}/report")
    def report(eid:int,body:Flag,request:Request,db:db_type,user:User=Depends(current)):
        throttle(request)
        if visible(db,eid).user_id==user.id:
            raise HTTPException(422,"You can remove your own entry.")
        db.execute(insert(Report).values(entry=eid,user_id=user.id,reason=body.reason).on_conflict_do_nothing())
        db.commit()
        return {"reported":True}

    @api.get("/admin/community")
    def queue(db:db_type,user:User=Depends(admin)):
        flags={}
        for r in db.scalars(select(Report).where(~Report.closed)):
            flags.setdefault(r.entry,[]).append(r.reason)
        items=db.scalars(select(Entry).where(Entry.hidden|Entry.id.in_(flags.keys())).order_by(Entry.id.desc()))
        return [dict(**describe(e,user),reasons=flags.get(e.id,[]),hidden=e.hidden) for e in items]

    @api.put("/admin/community/{eid}")
    def moderate(eid:int,body:Decision,db:db_type,user:User=Depends(admin)):
        entry=db.get(Entry,eid)
        if not entry:
            raise HTTPException(404,"Entry unavailable.")
        if body.action!="dismiss":
            entry.hidden=body.action=="hide"
        audit(db,user.id,f"community {body.action} · {eid}")
        db.execute(update(Report).where(Report.entry==eid).values(closed=True))
        db.commit()
        return {"hidden":entry.hidden}

