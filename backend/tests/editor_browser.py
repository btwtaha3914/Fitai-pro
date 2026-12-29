"""Local-only fixture. Run as python -m tests.editor_browser from backend."""
from uuid import uuid4
import os
import subprocess
from pathlib import Path
from sqlalchemy import delete
from app.db import Session, User, Exercise, settings, engine
from app.main import hasher

if settings.app_origin != "http://127.0.0.1:3100" or engine.url.host not in ("localhost","127.0.0.1"):
    raise SystemExit("Local integration tests only.")

name="QA "+uuid4().hex
password=uuid4().hex
email=uuid4().hex+"@example.com"
with Session() as db:
    user=User(email=email, name=name, role="admin", experience="Advanced",
              password_hash=hasher.hash(password))
    db.add(user)
    db.commit()
    try:
        subprocess.run(["node","tests/editor.mjs"], cwd=Path(__file__).resolve().parents[2]/"frontend",
                       env=dict(os.environ, QA_NAME=name, QA_EMAIL=email, QA_PASS=password),check=True,timeout=120)
    finally:
        db.execute(delete(Exercise).where(Exercise.name==name))
        db.delete(user)
        db.commit()
