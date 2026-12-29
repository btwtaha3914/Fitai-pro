from datetime import datetime, date
from sqlalchemy import ForeignKey, String, DateTime, CheckConstraint, create_engine, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker
from pydantic_settings import BaseSettings, SettingsConfigDict


class Config(BaseSettings):
    database_url: str
    app_origin: str
    cookie_secure: bool = True
    billing_mode: str = "sandbox"
    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    stripe_prices: dict[str,str] = {}
    model_config = SettingsConfigDict(env_file=".env")


settings = Config()
url=settings.database_url
if url.startswith(("postgres://","postgresql://")):
    url="postgresql+psycopg://"+url.split("://",1)[1]
engine = create_engine(url, pool_pre_ping=True,pool_size=2,max_overflow=2)
Session = sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    __table_args__ = (CheckConstraint("role in ('user','admin','platform','content','fitness','nutrition','ai','support','finance','moderator')"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(320), unique=True)
    name: Mapped[str] = mapped_column(String(80))
    recovery_hash: Mapped[str | None] = mapped_column(String(64))
    password_hash: Mapped[str]
    suspended: Mapped[bool] = mapped_column(default=False)
    role: Mapped[str] = mapped_column(default="user")
    experience: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Login(Base):
    __tablename__ = "sessions"
    digest: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


def get_db():
    with Session() as db:
        yield db


from sqlalchemy import JSON


class Training(Base):
    __tablename__ = "training"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    plan: Mapped[dict] = mapped_column(JSON)
    goal: Mapped[str] = mapped_column(String(80))
    days: Mapped[int]
    preferences: Mapped[dict] = mapped_column(JSON, default=dict, server_default="{}")


class Completion(Base):
    __tablename__ = "completions"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    plan: Mapped[dict] = mapped_column(JSON)
    seconds: Mapped[int]
    finished: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Nutrition(Base):
    __tablename__ = "nutrition"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    day: Mapped[date] = mapped_column(primary_key=True)
    glasses: Mapped[int]
    meals: Mapped[dict] = mapped_column(JSON)


class Exercise(Base):
    __tablename__ = "exercises"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(index=True)
    primary: Mapped[str] = mapped_column(index=True)
    secondary: Mapped[str]
    category: Mapped[str] = mapped_column(index=True)
    equipment: Mapped[str]
    difficulty: Mapped[str]
    details: Mapped[dict] = mapped_column(JSON)
    archived: Mapped[bool] = mapped_column(default=False)
    revision: Mapped[int] = mapped_column(default=1)


class Conversation(Base):
    __tablename__ = "conversations"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    messages: Mapped[list] = mapped_column(JSON)


class MealBoard(Base):
    __tablename__ = "meal_boards"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    board: Mapped[dict] = mapped_column(JSON)


class Measurement(Base):
    __tablename__="measurements"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id",ondelete="CASCADE"),index=True)
    day: Mapped[date]
    metric: Mapped[str]
    value: Mapped[float]


class Entry(Base):
    __tablename__="community_entries"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id",ondelete="CASCADE"),index=True)
    parent: Mapped[int | None] = mapped_column(ForeignKey("community_entries.id",ondelete="CASCADE"))
    content: Mapped[str]
    badge: Mapped[str | None]
    hidden: Mapped[bool] = mapped_column(default=False)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True),server_default=func.now())


class Like(Base):
    __tablename__="community_likes"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id",ondelete="CASCADE"),primary_key=True)
    entry: Mapped[int] = mapped_column(ForeignKey("community_entries.id",ondelete="CASCADE"),primary_key=True)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True),server_default=func.now())


class Report(Base):
    __tablename__="community_reports"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id",ondelete="CASCADE"),primary_key=True)
    entry: Mapped[int] = mapped_column(ForeignKey("community_entries.id",ondelete="CASCADE"),primary_key=True)
    reason: Mapped[str]
    closed: Mapped[bool] = mapped_column(default=False)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True),server_default=func.now())


class Editorial(Base):
    __tablename__ = "editorial"
    key: Mapped[str] = mapped_column(String(80),primary_key=True)
    kind: Mapped[str] = mapped_column(String(20),index=True)
    revision: Mapped[int]
    published: Mapped[bool]
    body: Mapped[dict] = mapped_column(JSON)


class AdminEvent(Base):
    __tablename__ = "admin_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    actor: Mapped[int | None] = mapped_column(ForeignKey("users.id",ondelete="SET NULL"))
    operation: Mapped[str] = mapped_column(String(120))
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True),server_default=func.now())


def audit(db,actor,operation):
    db.add(AdminEvent(actor=actor,operation=operation))


def controls(db):
    row=db.get(Editorial,"settings")
    return row.body if row else {"signup":True,"posting":True,"notice":""}
