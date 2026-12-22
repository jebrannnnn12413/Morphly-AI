import asyncio
import contextlib
import hashlib
import io
import json
import logging
import re
import shutil
import threading
import time
from collections import defaultdict, deque
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi import (
    Depends,
    FastAPI,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
)
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, select
from starlette.middleware.sessions import SessionMiddleware

from .ai.provider import configured
from .auth import current, profile, router, session
from .config import MAX, ROOT, SECRET, SECURE, URL, env, retention
from .converters.extract import pages, raster
from .converters.inspectors import IMAGES, pdf, read_image, validate
from .converters.registry import TARGETS
from .db import Base, File, Job, Session, engine, owned
from .queue import cleanup, enqueue
from .schema import Request as Task
from .storage import (
    BUCKET,
    DATA,
    Problem,
    bucket,
    key,
    make_file,
    materialize,
    remove,
    store,
)

log = logging.getLogger("uvicorn.error")


async def janitor():
    while True:
        try:
            await asyncio.to_thread(cleanup)
        except Exception:
            log.error('{"event":"cleanup_error"}')
        await asyncio.sleep(60)


@contextlib.asynccontextmanager
async def lifespan(app):
    Base.metadata.create_all(engine)
    worker = asyncio.create_task(janitor())
    yield
    worker.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await worker


app = FastAPI(title="Morphly AI", version="1.0", lifespan=lifespan)
app.add_middleware(
    SessionMiddleware,
    secret_key=SECRET,
    https_only=SECURE,
    session_cookie="morph_oauth",
)
app.include_router(router)
DEMO = env("SAMPLES_ONLY") == "1"
allowed_samples = (
    {
        hashlib.sha256(p.read_bytes()).hexdigest(): p.suffix
        for p in (ROOT / "sample_files").glob("*")
        if p.is_file()
    }
    if DEMO
    else {}
)
hits = defaultdict(deque)
pdf_lock = threading.Lock()


@app.middleware("http")
async def guard(request: Request, call_next):
    path = request.url.path
    if path.startswith("/api/"):
        if request.method not in ("GET", "HEAD"):
            if (
                request.headers.get("origin")
                not in (None, URL, str(request.base_url).rstrip("/"))
                or request.headers.get("x-morphly") != "web"
            ):
                return JSONResponse({"detail": "Invalid request origin."}, 403)
            if int(request.headers.get("content-length", "0")) > MAX + 100000:
                return JSONResponse({"detail": "File too large."}, 413)
        auth = path.rsplit("/", 1)[-1] in ("register", "login", "reset", "forgot")
        group = "auth" if auth else "read" if request.method == "GET" else "write"
        q = hits[(request.client.host if request.client else "local", group)]
        now = time.monotonic()
        while q and q[0] < now - 60:
            q.popleft()
        if len(q) >= {"auth": 15, "read": 900, "write": 100}[group]:
            return JSONResponse({"detail": "Too many requests. Wait a minute."}, 429)
        q.append(now)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Frame-Options"] = "DENY"
    if path.startswith("/api/"):
        response.headers["Cache-Control"] = "private, no-store"
    return response


@app.exception_handler(Problem)
async def problem(request, e):
    return JSONResponse({"detail": str(e)}, 400)


@app.exception_handler(Exception)
async def errors(request, e):
    log.error(json.dumps({"event": "request_error", "kind": type(e).__name__}))
    return JSONResponse(
        {"detail": "Request failed. Check the file and try again."}, 500
    )


@app.get("/api/health")
def health():
    with Session() as db:
        db.execute(select(1))
    return {"ok": True}


@app.get("/api/me")
def me(user=Depends(current)):
    return {
        **profile(user),
        "provider": configured(),
        "demo": DEMO,
        "requireLogin": env("AI_REQUIRE_LOGIN") == "1",
        "targets": TARGETS,
        "max": MAX,
        "retention": retention(not user.email) / 3600,
        "embedding": env("EMBEDDING_MODEL", "local"),
        "ocr": bool(shutil.which("tesseract")),
    }


def need(db, table, id, user):
    row = owned(db, table, id, user.id)
    if not row:
        raise HTTPException(404, "Item unavailable, deleted or expired.")
    return row


@app.post("/api/files")
def upload(file: UploadFile, user=Depends(current), db=Depends(session)):
    raw = (file.filename or "").replace("\\", "/").split("/")[-1]
    name = re.sub(r'[\x00-\x1f<>:"|?*]', "_", raw).strip(" .")
    if not name or len(name) > 170:
        raise Problem("Use a shorter filename.")
    with TemporaryDirectory() as tmp:
        path = Path(tmp) / ("input" + Path(name).suffix.lower())
        with path.open("wb") as dest:
            while block := file.file.read(1024 * 512):
                if dest.tell() + len(block) > MAX:
                    raise HTTPException(413, "File exceeds the upload limit.")
                dest.write(block)
        if DEMO:
            with path.open("rb") as src:
                if (
                    allowed_samples.get(hashlib.file_digest(src, "sha256").hexdigest())
                    != path.suffix
                ):
                    raise Problem(
                        "This demo accepts the bundled samples only. Try the campus report on the home page."
                    )
        with pdf_lock:
            validate(path)
        item = make_file(user, path, name)
        prior = db.scalar(
            select(File).where(
                File.owner == user.id,
                File.digest == item.digest,
                File.ext == item.ext,
                File.expires > time.time(),
                File.source.is_(None),
            )
        )
        if prior:
            return {**prior.view(), "duplicate": True}
        if (
            db.scalar(
                select(func.count()).select_from(File).where(File.owner == user.id)
            )
            >= 200
        ):
            raise Problem("Workspace limit reached. Delete older files.")
        store(item, path)
        db.add(item)
        try:
            db.commit()
        except Exception:
            remove(item)
            raise
        return item.view()


@app.get("/api/files")
def files(
    offset: int = Query(0, ge=0),
    limit: int = Query(50, le=200, ge=1),
    user=Depends(current),
    db=Depends(session),
):
    return [
        f.view()
        for f in db.scalars(
            select(File)
            .where(File.owner == user.id, File.expires > time.time())
            .order_by(File.created.desc())
            .offset(offset)
            .limit(limit)
        )
    ]


@app.get("/api/files/{id}/download")
def download(id: str, user=Depends(current), db=Depends(session)):
    item = need(db, File, id, user)
    if BUCKET:
        from urllib.parse import quote

        stream = bucket().get_object(Bucket=BUCKET, Key=key(item))["Body"]
        return StreamingResponse(
            stream.iter_chunks(65536),
            headers={
                "Content-Disposition": "attachment; filename*=UTF-8''"
                + quote(item.name)
            },
            media_type="application/octet-stream",
        )
    return FileResponse(
        DATA / key(item), filename=item.name, media_type="application/octet-stream"
    )


@app.get("/api/files/{id}/preview")
def preview(
    id: str,
    page: int = Query(1, ge=1),
    picture: bool = False,
    thumb: bool = False,
    search: str = Query("", max_length=160),
    user=Depends(current),
    db=Depends(session),
):
    item = need(db, File, id, user)
    with materialize(item) as path, pdf_lock:
        if item.ext == "pdf":
            with pdf(path) as doc:
                if page > len(doc):
                    raise Problem("Page unavailable.")
                p = doc[page - 1]
                if picture:
                    for rect in p.search_for(search)[:100] if search else []:
                        p.add_highlight_annot(rect)
                    return Response(
                        raster(p, 21 if thumb else 125).tobytes("png"),
                        media_type="image/png",
                    )
                return dict(
                    count=len(doc),
                    text=p.get_text(sort=True)[:60000],
                    matches=[i + 1 for i, p in enumerate(doc) if p.search_for(search)]
                    if search
                    else [],
                )
        if item.ext in IMAGES | {"svg"}:
            if picture:
                im = read_image(path)
                im.thumbnail((1600, 1600))
                buf = io.BytesIO()
                im.save(buf, "PNG")
                return Response(buf.getvalue(), media_type="image/png")
            return dict(count=1, text="", matches=[])
        if item.ext in ("doc", "ppt", "rtf", "zip"):
            return dict(
                count=1,
                text="Download to open this format in its native app.",
                matches=[],
            )
        blocks = pages(path, False)
        if page > len(blocks):
            raise Problem("Section unavailable.")
        return dict(
            count=len(blocks),
            text=blocks[page - 1][:100000],
            matches=[
                i + 1
                for i, b in enumerate(blocks)
                if search and search.lower() in b.lower()
            ],
        )


@app.delete("/api/files/{id}")
def delete_file(id: str, user=Depends(current), db=Depends(session)):
    item = need(db, File, id, user)
    for job in db.scalars(select(Job).where(Job.owner == user.id).with_for_update()):
        if id in job.request.get("files", []):
            db.delete(job)
        elif id in [f["id"] for f in job.result.get("outputs", [])]:
            job.result = {
                **job.result,
                "outputs": [f for f in job.result["outputs"] if f["id"] != id],
            }
    remove(item)
    db.delete(item)
    db.commit()
    return {"ok": True}


@app.post("/api/jobs", status_code=202)
def submit(data: Task, user=Depends(current), db=Depends(session)):
    if data.ai and env("AI_REQUIRE_LOGIN") == "1" and not user.email:
        raise HTTPException(403, "Sign in to use the configured AI provider.")
    if data.ai and not configured():
        raise Problem("No AI provider configured. Switch to local tools.")
    if data.tool in ("unlock", "protect") and not data.password:
        raise Problem("Enter the PDF password.")
    if data.tool == "resize" and not (data.width or data.height):
        raise Problem("Set the width or height.")
    if data.password and data.tool not in ("protect", "unlock"):
        raise Problem("Use Protect or Unlock to supply a password.")
    if len(set(data.files)) != len(data.files):
        raise Problem("Select each file only once.")
    items = [need(db, File, id, user) for id in data.files]
    if sum(f.size for f in items) > MAX * 4:
        raise Problem("Task exceeds the combined input limit.")
    if (
        db.scalar(
            select(func.count())
            .select_from(Job)
            .where(Job.owner == user.id, Job.state.in_(["queued", "processing"]))
        )
        >= 20
    ):
        raise Problem("Wait for an active task to finish.")
    job = Job(
        owner=user.id, request=data.model_dump(), expires=min(i.expires for i in items)
    )
    db.add(job)
    db.commit()
    log.info(json.dumps(dict(event="queued", id=job.id, tool=data.tool)))
    enqueue(job.id, data.password)
    return job.view()


@app.get("/api/jobs")
def jobs(
    offset: int = Query(0, ge=0),
    limit: int = Query(30, le=100, ge=1),
    user=Depends(current),
    db=Depends(session),
):
    return [
        j.view()
        for j in db.scalars(
            select(Job)
            .where(Job.owner == user.id, Job.expires > time.time())
            .order_by(Job.created.desc())
            .offset(offset)
            .limit(limit)
        )
    ]


@app.get("/api/jobs/{id}")
def status(id: str, user=Depends(current), db=Depends(session)):
    return need(db, Job, id, user).view()


@app.post("/api/jobs/{id}/cancel")
def cancel(id: str, user=Depends(current), db=Depends(session)):
    job = db.scalar(
        select(Job).where(Job.owner == user.id, Job.id == id).with_for_update()
    )
    if not job:
        raise HTTPException(404, "Unknown task.")
    if job.state in ("queued", "processing"):
        job.state = "cancelled"
        db.commit()
    return job.view()


@app.get("/api/events")
async def events(request: Request, user=Depends(current), db=Depends(session)):
    owner = user.id
    db.close()

    def snapshot():
        with Session() as db:
            return [
                (j.id, j.state, j.updated)
                for j in db.execute(
                    select(Job.id, Job.state, Job.updated)
                    .where(Job.owner == owner, Job.expires > time.time())
                    .order_by(Job.created.desc())
                    .limit(40)
                )
            ]

    async def stream():
        last = None
        for i in range(300):
            if await request.is_disconnected():
                break
            state = await asyncio.to_thread(snapshot)
            if state != last:
                yield "data: " + json.dumps(state) + "\n\n"
                last = state
            elif i % 25 == 0:
                yield ": heartbeat\n\n"
            await asyncio.sleep(
                0.55 if any(row[1] in ("processing", "queued") for row in state) else 2
            )

    return StreamingResponse(
        stream(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"}
    )


dist = ROOT / "frontend/out"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True), name="ui")
