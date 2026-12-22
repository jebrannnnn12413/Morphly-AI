import concurrent.futures
import json
import os
import shutil
import signal
import subprocess
import sys
import time

from sqlalchemy import delete, select, update

from .config import DATA, REDIS, ROOT, TIMEOUT, env
from .db import Account, File, Job, Login, Session
from .storage import remove

pool = concurrent.futures.ThreadPoolExecutor(int(env("WORKERS", "2")))


def fail(job_id, msg):
    with Session() as db:
        db.execute(
            update(Job)
            .where(Job.id == job_id, Job.state.in_(["queued", "processing"]))
            .values(state="failed", error=msg)
        )
        db.commit()


def perform(job_id, password=""):
    """Claim once, then supervise a cancellable conversion process."""
    with Session() as db:
        claimed = db.execute(
            update(Job)
            .where(Job.id == job_id, Job.state == "queued")
            .values(state="processing")
        ).rowcount
        db.commit()
        if not claimed:
            return
    start = time.monotonic()
    proc = None
    try:
        cmd = [sys.executable, "-m", "app.runner", job_id]
        proc = subprocess.Popen(
            cmd,
            cwd=ROOT / "backend",
            stdin=subprocess.PIPE,
            stdout=subprocess.DEVNULL,
            start_new_session=os.name != "nt",
            env={**os.environ, "OPENBLAS_NUM_THREADS": "1", "OMP_NUM_THREADS": "1"},
        )
        proc.stdin.write(json.dumps(password).encode())
        proc.stdin.close()
        while proc.poll() is None:
            with Session() as db:
                state = db.scalar(select(Job.state).where(Job.id == job_id))
            if state != "processing" or time.monotonic() - start > TIMEOUT:
                if os.name == "nt":
                    proc.kill()
                else:
                    os.killpg(proc.pid, signal.SIGKILL)
                proc.wait()
                if state == "processing":
                    fail(job_id, "Time limit exceeded. Try fewer pages.")
                break
            time.sleep(0.18)
        if proc.returncode:
            fail(job_id, "Worker stopped. Retry this task.")
    except Exception:
        fail(job_id, "Worker unavailable. Retry this task.")
    finally:
        if proc and proc.poll() is None:
            proc.kill()
        shutil.rmtree(DATA / ("task-" + job_id), ignore_errors=True)


def enqueue(job_id, password=""):
    if REDIS and not password:
        try:
            from redis import Redis
            from rq import Queue

            Queue(
                "morphly", connection=Redis.from_url(REDIS, socket_connect_timeout=3)
            ).enqueue(
                perform, job_id, job_timeout=TIMEOUT + 30, result_ttl=0, failure_ttl=600
            )
        except Exception:
            fail(job_id, "Queue offline. Start Redis and retry.")
    else:
        pool.submit(perform, job_id, password)


def cleanup():
    now = time.time()
    with Session() as db:
        for f in db.scalars(select(File).where(File.expires <= now)):
            remove(f)
            db.delete(f)
        db.execute(delete(Login).where(Login.expires <= now))
        db.execute(
            update(Job)
            .where(
                Job.state.in_(["processing", "queued"]),
                Job.updated < now - TIMEOUT - 60,
            )
            .values(state="failed", error="Task interrupted. Retry to restart.")
        )
        db.execute(
            update(Job)
            .where(Job.expires <= now)
            .values(state="expired", result={}, request={}, steps=[], error=None)
        )
        db.execute(delete(Job).where(Job.expires < now - 3600))
        db.flush()
        db.execute(
            delete(Account).where(
                Account.email.is_(None),
                ~Account.id.in_(select(Login.owner)),
                ~Account.id.in_(select(File.owner)),
            )
        )
        db.commit()
    for path in DATA.glob("task-*"):
        if path.is_dir() and path.stat().st_mtime < now - TIMEOUT - 120:
            shutil.rmtree(path, ignore_errors=True)
