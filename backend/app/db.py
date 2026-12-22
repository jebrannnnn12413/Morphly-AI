import time
from uuid import uuid4

from sqlalchemy import (
    JSON,
    Column,
    Float,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
    Text,
    create_engine,
    event,
    select,
)
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import DATABASE


def uid():
    return uuid4().hex


engine = create_engine(
    DATABASE,
    pool_pre_ping=True,
    connect_args={"timeout": 30, "check_same_thread": False}
    if DATABASE.startswith("sqlite")
    else {},
)
if engine.dialect.name == "sqlite":

    @event.listens_for(engine, "connect")
    def pragmas(dbapi_connection, record):
        dbapi_connection.execute("PRAGMA foreign_keys=ON")
        dbapi_connection.execute("PRAGMA journal_mode=WAL")


Session = sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class Account(Base):
    __tablename__ = "accounts"
    id = Column(String, primary_key=True, default=uid)
    email = Column(String, unique=True)
    name = Column(String, default="Guest")
    password = Column(String)
    google = Column(String, unique=True)
    version = Column(Integer, default=1)
    prefs = Column(JSON, default=dict)
    created = Column(Float, default=time.time)


class Login(Base):
    __tablename__ = "sessions"
    token = Column(String, primary_key=True)
    owner = Column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    expires = Column(Float)


class File(Base):
    __tablename__ = "files"
    id = Column(String, primary_key=True, default=uid)
    owner = Column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    name = Column(String)
    ext = Column(String)
    size = Column(Integer)
    digest = Column(String, index=True)
    created = Column(Float, default=time.time)
    expires = Column(Float, index=True)
    source = Column(String, index=True)

    def view(self):
        return {
            key: getattr(self, key)
            for key in ("id", "name", "ext", "size", "created", "expires", "source")
        }


class Passage(Base):
    __tablename__ = "passages"
    id = Column(Integer, primary_key=True)
    file = Column(ForeignKey("files.id", ondelete="CASCADE"), index=True)
    page = Column(Integer)
    heading = Column(String)
    body = Column(Text)
    model = Column(String)
    vector = Column(LargeBinary)


class Job(Base):
    __tablename__ = "jobs"
    id = Column(String, primary_key=True, default=uid)
    owner = Column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    state = Column(String, default="queued")
    request = Column(JSON)
    steps = Column(JSON, default=list)
    result = Column(JSON, default=dict)
    error = Column(String)
    created = Column(Float, default=time.time, index=True)
    updated = Column(Float, default=time.time, onupdate=time.time)
    expires = Column(Float, index=True)

    def view(self):
        return {
            key: getattr(self, key)
            for key in (
                "id",
                "state",
                "request",
                "steps",
                "result",
                "error",
                "created",
                "updated",
            )
        }


def owned(db, model, key, owner):
    return db.scalar(
        select(model).where(
            model.id == key, model.owner == owner, model.expires > time.time()
        )
    )
