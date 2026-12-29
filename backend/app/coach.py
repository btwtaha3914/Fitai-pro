import json
import re
from datetime import date, timedelta
from pathlib import Path

from fastapi import Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy import select, delete, func
from sqlalchemy.dialects.postgresql import insert

from .db import Conversation, Completion, Training, Exercise, User, Login
from .coach_model import provider, route

ANATOMY = json.loads(Path(__file__).with_name("anatomy.json").read_text(encoding="utf8"))
ALIASES = {"abs":"Core","pecs":"Chest","quads":"Quadriceps","arms":"Biceps","legs":"Quadriceps",
           "delts":"Shoulders","abdominals":"Core","calf":"Calves","shoulder":"Shoulders","glute":"Glutes"}
LEVELS = ["Beginner","Intermediate","Advanced"]


class Question(BaseModel):
    text: str = Field(min_length=1, max_length=600, pattern=r"\S")
    today: date
    previous: int | None = None
    topic: str = Field(default="", max_length=35)
    guest_ids: list[int] = Field(default_factory=list, max_length=30)
    guest_stats: list[int] = Field(default_factory=list, max_length=6)


def answer(db, user, body, messages):
    q = body.text.strip().lower()
    intent = route(q)
    last = messages[-1] if messages else {}
    result = {"question":body.text, "intent":intent, "ids":[], "topic":""}
    def reply(text, **extras):
        return {**result, "text":text, **extras}

    if re.search(r"\b(diagnos\w*|pain\w*|hurt\w*|injur\w*|symptoms?|medic\w*|pregnan\w*|dizz\w*|faint\w*|steroids?|starv\w*|guarantee\w*|unsafe|overtrain\w*|crash diet|disorder|fracture\w*|surgery|illness)\b", q):
        return reply("I can help with general fitness education. I can’t diagnose symptoms, prescribe treatment or promise results. Stop any activity causing discomfort and ask a qualified health professional for individual advice.",intent="safety")

    data = db.get(Training,user.id) if user else None
    prefs = data.preferences if data else {}
    plan = data.plan if data else {}
    ids = [m["id"] for m in plan.get("moves",[])] if user else body.guest_ids
    today = body.today
    stats = [0]*6
    if user:
        for entry in db.scalars(select(Completion).where(Completion.user_id==user.id,
                Completion.finished >= today-timedelta(days=14))):
            age = (today-entry.finished.date()).days
            if 0 <= age < 14:
                n = 0 if age < 7 else 3
                stats[n]+=1
                stats[n+1]+=entry.seconds
                stats[n+2]+=sum(m["sets"] for m in entry.plan["moves"])
    elif len(body.guest_stats)==6:
        stats = body.guest_stats
    if intent=="progress":
        count, seconds, sets, before, old, previous = stats
        target = f" Your weekly target is {data.days} training days." if data else ""
        return reply(f"Last 7 days · {count} sessions, {sets} sets and {seconds//60} min {seconds%60}s.\nPrevious 7 days · {before} sessions, {previous} sets and {old//60} min.\n"+(
            f"Change · {count-before:+} sessions and {sets-previous:+} sets." if count or before else "Complete a live workout to start tracking.")+target+" A higher set count alone doesn’t measure strength.",stats=stats)
    if intent=="rest":
        return reply(f"You logged {stats[0]} sessions over the last seven days. Leave a full rest day between strength sessions for the same muscles. If you feel tired, choose rest or light movement and reassess before the next session. Don’t double up to catch up.")
    if intent=="nutrition":
        return reply("Protein supplies building blocks for tissue repair. Carbohydrates provide energy, fats help absorb certain vitamins, and fiber supports digestion. A practical meal combines a protein source, whole grains and varied vegetables or fruit.")
    if intent=="meal":
        from .subscriptions import require_feature
        require_feature(db,user.id,"meals")
        from .nutrition import catalog, board_for
        board = board_for(db,user)
        slots = ["breakfast","lunch","dinner","snack"]
        requested = [slot for slot in slots if slot in q] or slots
        choices = [r for r in catalog(db).values() if r["published"] and board.permits(r)]
        choices.sort(key=lambda r:r["key"] not in board.favorites)
        lines = [slot.title()+" · "+next((r["title"] for r in choices if r["slot"]==slot),"No matching recipe") for slot in requested]
        return reply("\n".join(lines)+"\nOpen Nutrition for ingredients. Check labels and cross-contact before preparing food.")
    if intent=="schedule":
        slots = sorted(plan.get("calendar",[]),key=lambda x:x["date"])
        finished = {h.plan.get("date") for h in db.scalars(select(Completion).where(Completion.user_id==user.id))} if user else set()
        missed = [x for x in slots if x["date"]<str(today) and x["date"] not in finished]
        upcoming = [x for x in slots if x["date"]>=str(today) and x["date"] not in finished]
        if missed:
            busy = {x["date"] for x in slots}|finished
            free = next((today+timedelta(days=i) for i in range(28) if all(str(today+timedelta(days=i+j)) not in busy for j in (-1,0,1))),None)
            if free:
                return reply(f"Move {missed[-1]['name']} from {missed[-1]['date']} to {free}? That leaves a clear day on each side. Review your availability first.",shift=[missed[-1]["date"],str(free)])
        return reply((f"Next up · {upcoming[0]['name']} on {upcoming[0]['date']}. " if upcoming else "")+"Use the calendar to choose an available day with recovery time. Skip a missed session if it would crowd your week.")
    library = list(db.scalars(select(Exercise).where(~Exercise.archived).order_by(Exercise.id)))
    lookup = {e.id:e for e in library}
    def contains(s):
        return re.search(r"\b"+re.escape(s.lower())+r"s?\b",q)
    group = next((x for x in sorted(ANATOMY,key=len,reverse=True) if contains(x)),None)
    group = group or next((v for k,v in ALIASES.items() if contains(k)),None)
    exact = max((e for e in library if contains(e.name)),key=lambda e:len(e.name),default=None)
    words = set(re.findall(r"[a-z]+",q)) - set("how do i a the to my me show explain perform replace instead of what is can you please".split())
    if not exact and words:
        def overlap(e):
            name=set(re.findall(r"[a-z]+",e.name.lower()))
            return len(name & words)/len(name | words)
        candidate=max(library,key=overlap,default=None)
        if candidate and overlap(candidate)>=0.48:
            exact=candidate
    previous_ids=last.get("ids",[]) if user else ([body.previous] if body.previous is not None else [])
    prior=lookup.get(previous_ids[0]) if previous_ids else None
    if "second" in q and len(previous_ids)>1:
        prior=lookup.get(previous_ids[1])
    if not group and not exact:
        group=last.get("topic") if user else body.topic
    if group not in ANATOMY:
        group=None
    if exact and intent in ("help","anatomy","ideas") and not re.search("suggest|recommend|ideas",q):
        intent="form"
    if intent=="help" and group:
        intent="anatomy"
    if intent in ("replace","form") and not exact:
        exact=prior or next((lookup[i] for i in ids if i in lookup),None)
    if exact:
        group=exact.primary
    if group=="Full body":
        group=None
    result.update(intent=intent,topic=group or "")
    if intent=="anatomy" and group:
        return reply(" · ".join(ANATOMY[group]))
    if intent=="form":
        if not exact:
            return reply("Which exercise? Use a name from the library, such as Dumbbell Curl.")
        d=exact.details
        steps="\n".join(f"{i+1}. {s}" for i,s in enumerate(d["steps"][:6]))
        return reply(f"{exact.name} · {exact.primary} · {exact.equipment}\n{steps}\nWatch for · {d['mistakes']}\n{d['safety']}",ids=[exact.id])
    if intent not in ("plan","ideas","replace"):
        return reply("I can explain a movement or muscle, suggest exercises, prepare a workout, review progress or discuss meals and recovery. Try “How do I do a dumbbell curl?”")
    gear = next((e.equipment for e in library if contains(e.equipment.lower().rstrip("s"))),None)
    if re.search("no equipment|without equipment|bodyweight|at home",q):
        gear="Bodyweight"
    if "without dumbbell" in q:
        gear="Bodyweight"
    available=prefs.get("equipment","").lower()
    level=user.experience if user else "Beginner"
    if "beginner" in q:
        level="Beginner"
    def allowed(e):
        if gear:
            return e.equipment==gear
        if available or prefs.get("environment")=="Home":
            return e.equipment=="Bodyweight" or e.equipment.lower().rstrip("s") in available
        return True
    options=[e for e in library if (not group or e.primary==group) and allowed(e)
             and e.difficulty in LEVELS[:LEVELS.index(level)+1] and (not exact or e.id!=exact.id)
             and (intent!="replace" or e.id not in ids)]
    goal=" ".join(prefs.get("goals",[])) or (data.goal if data else "General fitness")
    mobility="mobil" in (goal+" "+q).lower() or "stretch" in q
    options.sort(key=lambda e:(e.id in ids,(e.category in ("Stretching","Mobility","Recovery"))!=mobility,
                               e.category!=exact.category if exact else False,not e.details.get("local"),e.id))
    minutes=re.search(r"\b([1-9]\d?)\s*min",q)
    limit=min(6,max(1,(int(minutes[1]) if minutes else prefs.get("duration",30))//6)) if intent=="plan" else 3
    chosen=[]
    while options and len(chosen)<limit:
        pick=next((e for e in options if all(c.primary!=e.primary for c in chosen)),options[0])
        chosen.append(pick)
        options.remove(pick)
    if not chosen:
        return reply("No suitable match for those filters. Try another muscle or check your equipment in Profile.")
    result["ids"]=[e.id for e in chosen]
    note=" Review your profile limitations before starting." if prefs.get("limitations") else ""
    if intent=="plan":
        return reply(f"{level} · {goal or 'General fitness'}. Review this session before loading it into the editor. Adjust the sets and rest to fit your available time."+note,
                     moves=[dict(id=e.id,sets=min(2,e.details["sets"]),reps=e.details["reps"]) for e in chosen])
    if intent=="replace" and exact:
        return reply(f"Alternatives to {exact.name} targeting {exact.primary}. Check the equipment and movement before swapping."+note,swap=exact.id)
    return reply(f"{level} options for {group or 'different muscle groups'}. Choose a movement to see its demonstration."+note)


def routes(api, db_type, current, throttle):
    @api.get("/coach")
    def history(db:db_type,user=Depends(current)):
        row=db.get(Conversation,user.id) if user else None
        return {"messages":row.messages if row else [],"account":bool(user),"model":"MiniLM" if provider() else "Keyword mode"}

    @api.delete("/coach")
    def clear(db:db_type,user=Depends(current)):
        if user:
            db.execute(delete(Conversation).where(Conversation.user_id==user.id))
            db.commit()
        return {"messages":[]}

    @api.post("/coach")
    def chat(body:Question,request:Request,db:db_type,user=Depends(current)):
        throttle(request)
        from .subscriptions import consume
        consume(db,user.id,"messages")
        row=db.get(Conversation,user.id) if user else None
        messages=row.messages if row else []
        item=answer(db,user,body,messages)
        if item.get("moves"):
            consume(db,user.id,"generations")
        if user:
            items=messages[-19:]+[item]
            db.execute(insert(Conversation).values(user_id=user.id,messages=items).on_conflict_do_update(
                index_elements=["user_id"],set_={"messages":items}))
            db.commit()
        return item
