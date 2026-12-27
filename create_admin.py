"""Create a new administrator from a trusted local database console."""
from getpass import getpass

from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError

from app.db import User, Session, engine
from app.main import Registration, hasher


def create():
    if engine.url.host not in ("127.0.0.1", "localhost"):
        raise SystemExit("Only local development databases are supported.")
    email = input("New administrator email: ").strip()
    password = getpass("New password (12–128 characters): ")
    if password != getpass("Repeat password: "):
        raise SystemExit("Passwords differ.")
    try:
        details = Registration(email=email, name="Platform administrator",
                               experience="Intermediate", password=password)
    except ValidationError:
        raise SystemExit("Check the email and password length.") from None
    with Session() as db:
        db.add(User(email=details.email.lower(), name=details.name, role="admin",
                    experience=details.experience, password_hash=hasher.hash(password)))
        try:
            db.commit()
        except IntegrityError:
            raise SystemExit("Email already registered. No roles were changed.") from None
    print("Created a local administrator. Sign in and open Administration.")


if __name__ == "__main__":
    create()
