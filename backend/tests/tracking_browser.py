import os
from uuid import uuid4
from pathlib import Path
import subprocess
from app.db import Session,User,settings,engine
from app.main import hasher
from app.subscriptions import Membership

if settings.app_origin!="http://127.0.0.1:3100" or engine.url.host not in ("localhost","127.0.0.1"):
    raise SystemExit("Local tests only.")
password=uuid4().hex
with Session() as db:
    users=[User(email=uuid4().hex+"@example.com",name=name,experience="Intermediate",
            password_hash=hasher.hash(password)) for name in ["Avery","Taylor","Jordan"]]
    db.add_all(users)
    db.flush()
    db.add(Membership(user_id=users[0].id,tier="Premium",source="grant"))
    db.commit()
    try:
        subprocess.run(["node","tests/tracking_browser.mjs"],cwd=Path(__file__).resolve().parents[2]/"frontend",
            env=dict(os.environ,QA_OWNER=users[0].email,QA_CLIENT=users[1].email,QA_STAFF=users[2].email,QA_PASS=password),
            check=True,timeout=165)
    finally:
        for u in users:
            db.delete(u)
        db.commit()
