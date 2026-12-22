import hashlib
import re
import secrets
import smtplib
import ssl
import time
from email.message import EmailMessage

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Request,
    Response,
)
from fastapi.responses import RedirectResponse
from itsdangerous import BadSignature, URLSafeTimedSerializer
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from .config import SECRET, SECURE, URL, env
from .db import Account, File, Login, Session
from .schema import Request as Task
from .storage import remove

router = APIRouter(prefix="/api")
hasher = PasswordHasher()
signer = URLSafeTimedSerializer(SECRET, salt="reset")
GOOGLE = bool(env("GOOGLE_CLIENT_ID") and env("GOOGLE_CLIENT_SECRET"))
SMTP = bool(env("SMTP_HOST") and env("SMTP_FROM"))
if GOOGLE:
    from authlib.integrations.starlette_client import OAuth

    oauth = OAuth()
    oauth.register(
        name="google",
        client_id=env("GOOGLE_CLIENT_ID"),
        client_secret=env("GOOGLE_CLIENT_SECRET"),
        server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
        client_kwargs={"scope": "openid email profile"},
    )


def session():
    with Session() as db:
        yield db


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def revoke(request, db):
    db.execute(
        delete(Login).where(Login.token == digest(request.cookies.get("morph", "")))
    )


def issue(response, db, user):
    token = secrets.token_urlsafe(32)
    ttl = 86400 * (14 if user.email else 1)
    db.add(Login(token=digest(token), owner=user.id, expires=time.time() + ttl))
    db.commit()
    response.set_cookie(
        "morph", token, max_age=ttl, httponly=True, samesite="lax", secure=SECURE
    )


def current(request: Request, response: Response, db=Depends(session)):
    entry = db.get(Login, digest(request.cookies.get("morph", "")))
    if entry and entry.expires > time.time():
        return db.get(Account, entry.owner)
    guest = Account()
    db.add(guest)
    db.flush()
    issue(response, db, guest)
    return guest


def profile(user):
    return dict(
        id=user.id,
        email=user.email,
        name=user.name,
        prefs=user.prefs,
        google=GOOGLE,
        reset=SMTP,
    )


class Credentials(BaseModel):
    email: str = Field("", max_length=254)
    password: str = Field("", max_length=128)
    token: str = Field("", max_length=500)


class Preferences(BaseModel):
    name: str = Field("Guest", min_length=1, max_length=60)
    dark: bool = False
    favourites: list[str] = Field(default_factory=list, max_length=50)
    workflows: dict[str, Task] = Field(default_factory=dict, max_length=30)


@router.put("/settings")
def update_settings(data: Preferences, user=Depends(current), db=Depends(session)):
    user.name = data.name
    user.prefs = data.model_dump(exclude={"name"})
    db.commit()
    return profile(user)


@router.post("/register")
def register(
    data: Credentials,
    request: Request,
    response: Response,
    user=Depends(current),
    db=Depends(session),
):
    email = data.email.lower().strip()
    if (
        user.email
        or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email)
        or len(data.password) < 10
    ):
        raise HTTPException(
            422, "Enter a valid email and a password of at least 10 characters."
        )
    user.email = email
    user.password = hasher.hash(data.password)
    user.name = email.split("@")[0][:60]
    revoke(request, db)
    try:
        issue(response, db, user)
    except IntegrityError:
        raise HTTPException(409, "This email is already registered.")
    return profile(user)


@router.post("/login")
def login(data: Credentials, request: Request, response: Response, db=Depends(session)):
    user = db.scalar(select(Account).where(Account.email == data.email.strip().lower()))
    try:
        if not user or not user.password:
            raise VerificationError
        hasher.verify(user.password, data.password)
    except VerificationError:
        raise HTTPException(401, "Incorrect email or password.")
    revoke(request, db)
    issue(response, db, user)
    return profile(user)


@router.post("/logout")
def logout(request: Request, response: Response, db=Depends(session)):
    revoke(request, db)
    db.commit()
    response.delete_cookie("morph")
    return {"ok": True}


@router.delete("/account")
def delete_account(response: Response, user=Depends(current), db=Depends(session)):
    for item in db.scalars(select(File).where(File.owner == user.id)):
        remove(item)
    db.delete(user)
    db.commit()
    response.delete_cookie("morph")
    return {"ok": True}


def send_reset(email, token):
    message = EmailMessage()
    message["Subject"] = "Reset your Morphly password"
    message["From"] = env("SMTP_FROM")
    message["To"] = email
    message.set_content("This link expires in 15 minutes.\n" + URL + "/#reset=" + token)
    with smtplib.SMTP(
        env("SMTP_HOST"), int(env("SMTP_PORT", "587")), timeout=10
    ) as smtp:
        smtp.starttls(context=ssl.create_default_context())
        if env("SMTP_USER"):
            smtp.login(env("SMTP_USER"), env("SMTP_PASSWORD"))
        smtp.send_message(message)


@router.post("/forgot")
def forgot(data: Credentials, background: BackgroundTasks, db=Depends(session)):
    if not SMTP:
        raise HTTPException(503, "Email delivery is disabled.")
    user = db.scalar(select(Account).where(Account.email == data.email.lower().strip()))
    if user and user.password:
        background.add_task(
            send_reset, user.email, signer.dumps([user.id, user.version])
        )
    return {"ok": True}


@router.post("/reset")
def reset(data: Credentials, db=Depends(session)):
    try:
        key, version = signer.loads(data.token, max_age=900)
    except BadSignature:
        raise HTTPException(400, "Reset link expired or invalid.")
    user = db.scalar(select(Account).where(Account.id == key).with_for_update())
    if not user or user.version != version or len(data.password) < 10:
        raise HTTPException(400, "Invalid link or password shorter than 10 characters.")
    user.password = hasher.hash(data.password)
    user.version += 1
    db.execute(delete(Login).where(Login.owner == key))
    db.commit()
    return {"ok": True}


@router.get("/google")
async def google(request: Request):
    if not GOOGLE:
        raise HTTPException(503, "Google login disabled.")
    return await oauth.google.authorize_redirect(request, URL + "/api/google/callback")


@router.get("/google/callback")
async def callback(request: Request, db=Depends(session)):
    if not GOOGLE:
        raise HTTPException(503, "Google login disabled.")
    token = await oauth.google.authorize_access_token(request)
    info = token["userinfo"]
    if not info.get("email_verified"):
        raise HTTPException(403, "Verified email required.")
    user = db.scalar(select(Account).where(Account.google == info["sub"]))
    if not user:
        user = Account(
            google=info["sub"],
            email=info["email"].lower(),
            name=info.get("name", "User")[:60],
        )
        db.add(user)
        try:
            db.flush()
        except IntegrityError:
            raise HTTPException(409, "Use your existing password to sign in.")
    response = RedirectResponse(URL + "/#workspace")
    revoke(request, db)
    issue(response, db, user)
    return response
