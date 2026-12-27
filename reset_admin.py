"""Interactive recovery for an existing owner on the local development database only."""
import sys
from getpass import getpass
from sqlalchemy import delete,select
from app.db import engine,User,Login,Session,audit
from app.main import hasher


def main():
    if engine.url.host not in ("127.0.0.1","localhost") or not sys.stdin.isatty():
        raise SystemExit("Use a private interactive terminal on the local development machine.")
    email=input("Existing Super Admin email: ").strip().lower()
    password=getpass("New password (12–128 characters): ")
    if not 12<=len(password)<=128 or password.isspace() or password!=getpass("Confirm new password: "):
        raise SystemExit("Password invalid or confirmation does not match. Nothing changed.")
    with Session() as db:
        owner=db.scalar(select(User).where(User.email==email,User.role=="admin",~User.suspended).with_for_update())
        if not owner:
            raise SystemExit("No active owner found. Nothing changed.")
        owner.password_hash=hasher.hash(password)
        owner.recovery_hash=None
        db.execute(delete(Login).where(Login.user_id==owner.id))
        audit(db,None,f"Local password recovery · Member {owner.id}")
        db.commit()
    print("Password updated. All prior sessions ended.")


if __name__=="__main__":
    main()
