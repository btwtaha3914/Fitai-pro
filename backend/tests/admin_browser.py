from uuid import uuid4
import os
import subprocess
from pathlib import Path
from app.db import Session, User, Exercise, settings, engine
from app.main import hasher

if settings.app_origin != "http://127.0.0.1:3100" or engine.url.host not in ("localhost","127.0.0.1"):
    raise SystemExit("Local tests only.")
secret=uuid4().hex
with Session() as db:
    users=[User(email=uuid4().hex+"@example.com",name="QA",role=role,experience="Advanced",
              password_hash=hasher.hash(secret)) for role in ["admin","user","support"]]
    sample=db.get(Exercise,4)
    exercise=Exercise(name="Media QA "+uuid4().hex,primary=sample.primary,secondary=sample.secondary,category=sample.category,
                      equipment=sample.equipment,difficulty=sample.difficulty,details=sample.details)
    db.add(exercise)
    db.add_all(users)
    db.commit()
    try:
        subprocess.run(["node","tests/phase25.mjs" if os.getenv("QA_PHASE25") else "tests/admin.mjs"],cwd=Path(__file__).resolve().parents[2]/"frontend",
            env=dict(os.environ,QA_VIDEO=exercise.name,QA_EMAIL=users[0].email,QA_MEMBER=users[1].email,QA_SUPPORT=users[2].email,QA_PASS=secret),check=True,timeout=125)
    finally:
        from app.videos import Edition,ROOT
        from sqlalchemy import select
        import re
        for edition in db.scalars(select(Edition).where(Edition.exercise==exercise.id)):
            for clip in edition.clips:
                if clip["source"]=="Upload" and clip["title"]==exercise.name and re.fullmatch("[0-9a-f]{32}",clip["code"]):
                    (ROOT/clip["code"]).unlink(missing_ok=True)
                    (ROOT/"frames"/(clip["code"]+"-"+str(clip["thumb"])+".jpg")).unlink(missing_ok=True)
        db.delete(exercise)
        for user in users:
            db.delete(user)
        db.commit()
