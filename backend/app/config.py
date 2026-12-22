import os
import secrets
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")


def env(key, fallback=""):
    return os.getenv(key) or fallback


DATA = Path(env("STORAGE_PATH", str(ROOT / "data"))).resolve()
DATA.mkdir(mode=0o700, exist_ok=True, parents=True)
DATABASE = env("DATABASE_URL", f"sqlite:///{DATA / 'morphly.db'}")
MAX = int(env("MAX_UPLOAD_SIZE", "25")) * 1024**2
TIMEOUT = int(env("JOB_TIMEOUT", "300"))
REDIS = env("REDIS_URL")
SECURE = env("SECURE_COOKIE") == "1"
URL = env("APP_URL", "http://localhost:8000").rstrip("/")
SECRET = env("SECRET_KEY")
if not SECRET:
    if SECURE or REDIS:
        raise RuntimeError("Set SECRET_KEY before using HTTPS or Redis")
    path = DATA / ".secret"
    if not path.exists():
        path.write_text(secrets.token_hex(32))
    SECRET = path.read_text().strip()


def retention(guest):
    return (
        float(env("GUEST_HOURS", "1") if guest else env("FILE_RETENTION_HOURS", "168"))
        * 3600
    )
