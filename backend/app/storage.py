import hashlib
import shutil
import time
from contextlib import contextmanager
from functools import lru_cache
from pathlib import Path
from tempfile import TemporaryDirectory

from .config import DATA, MAX, env, retention
from .db import File, uid


class Problem(Exception):
    """A safe, actionable error that the client can display."""


BUCKET = env("S3_BUCKET")


@lru_cache
def bucket():
    import boto3

    return boto3.client("s3", endpoint_url=env("S3_ENDPOINT") or None)


def key(item):
    return item.id + "." + item.ext


def remove(item):
    if BUCKET:
        bucket().delete_object(Bucket=BUCKET, Key=key(item))
    else:
        (DATA / key(item)).unlink(missing_ok=True)


@contextmanager
def materialize(item):
    if not BUCKET:
        yield DATA / key(item)
        return
    with TemporaryDirectory() as folder:
        path = Path(folder) / key(item)
        bucket().download_file(BUCKET, key(item), str(path))
        yield path


def make_file(user, path, name, source=None, expires=None):
    size = path.stat().st_size
    if not size:
        raise Problem("No output was produced. Check your file and options.")
    if size > MAX * 4:
        raise Problem(
            "Output exceeds the server limit. Try fewer pages or a lower resolution."
        )
    with path.open("rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    return File(
        id=uid(),
        owner=user.id,
        name=name,
        ext=name.rsplit(".", 1)[1].lower(),
        size=size,
        digest=digest,
        source=source,
        expires=expires or time.time() + retention(not user.email),
    )


def store(item, path):
    if BUCKET:
        bucket().upload_file(str(path), BUCKET, key(item))
    else:
        shutil.copyfile(path, DATA / key(item))
