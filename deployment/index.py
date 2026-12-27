"""ASGI entry point for a Vercel production deployment."""
import os
import sys
from pathlib import Path
from urllib.parse import parse_qs

root = Path(__file__).resolve().parents[1] / "backend"
sys.path.insert(0, str(root))
if not os.environ.get("DATABASE_URL"):
    raise RuntimeError("Connect production PostgreSQL before deploying.")
os.environ.setdefault("APP_ORIGIN", "https://" + os.environ["VERCEL_PROJECT_PRODUCTION_URL"])
os.environ["COOKIE_SECURE"] = "true"

from app.main import app
from app.db import engine
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import text

def migrate():
    cfg = Config()
    cfg.set_main_option("script_location", str(root / "migrations"))
    head = ScriptDirectory.from_config(cfg).get_current_head()
    with engine.begin() as conn:
        conn.execute(text("SELECT pg_advisory_xact_lock(834932301)"))
        if conn.scalar(text("SELECT to_regclass('public.alembic_version')")):
            if conn.scalar(text("SELECT version_num FROM alembic_version")) == head:
                return
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "head")

migrate()

@app.middleware("http")
async def restore_route(request, call_next):
    if request.scope["path"] in ("/api/index","/api/index.py","/api","/"):
        key = parse_qs(request.scope["query_string"].decode()).get("__fit_route", [""])[0]
        request.scope["path"] = "/api/v1/" + key.lstrip("/")
        request.scope["raw_path"] = request.scope["path"].encode()
    return await call_next(request)
