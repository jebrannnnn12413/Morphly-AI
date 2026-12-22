"""One bounded subprocess per task. Originals are never used as destinations."""

import json
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

from sqlalchemy import select

from .ai.answers import compare, respond
from .ai.planner import ANALYSIS, plan
from .ai.provider import Provider
from .ai.retrieval import index
from .config import DATA, MAX, env
from .converters.data import analyze
from .converters.documents import export
from .converters.extract import full_text
from .converters.registry import archive, convert
from .db import Account, File, Job, Session, owned
from .schema import Request
from .storage import Problem, make_file, materialize, remove, store


def past(db, job):
    messages = []
    others = db.scalars(
        select(Job)
        .where(
            Job.owner == job.owner, Job.state == "completed", Job.expires > time.time()
        )
        .order_by(Job.created.desc())
        .limit(25)
    )
    for older in others:
        if set(older.request["files"]) != set(job.request["files"]):
            continue
        for answer in older.result.get("answers", []):
            messages.append(
                {"question": older.request["prompt"], "answer": answer["text"][:1000]}
            )
        if len(messages) >= 3:
            break
    return messages[::-1]


def run(job_id, password):
    def progress(label):
        with Session() as db:
            current = db.get(Job, job_id)
            if not current or current.state != "processing":
                raise Problem("Task cancelled.")
            current.steps = [*current.steps, label]
            db.commit()

    with Session() as db:
        job = db.get(Job, job_id)
        req = Request(**job.request)
        user = db.get(Account, job.owner)
        items = [owned(db, File, f, user.id) for f in req.files]
        history = past(db, job)
    if not all(items):
        raise Problem("An input has expired or was deleted.")
    provider = Provider()
    steps = plan(req, [f.ext for f in items], provider, progress)
    if not steps:
        raise Problem(
            "Please specify the action and output format, for example “Convert to PDF”."
        )
    root = DATA / ("task-" + job_id)
    root.mkdir(exist_ok=True)
    paths = []
    for i, item in enumerate(items):
        name = (
            re.sub(r"[^\w .-]", "_", Path(item.name).stem).strip(" .")[:80] or "input"
        )
        dest = root / f"{i + 1}-{name}.{item.ext}"
        with materialize(item) as src:
            shutil.copyfile(src, dest)
        paths.append(dest)
    progress(f"Loaded {len(items)} selected file(s)")
    passages = []
    model = env("EMBEDDING_MODEL", "local")
    answers = []
    outputs = []
    for number, step in enumerate(steps):
        folder = root / str(number)
        folder.mkdir()
        tool = step.tool
        progress("Started " + tool.replace("_", " "))
        if tool in ANALYSIS:
            if not passages:
                for item, p in zip(items, paths):
                    passages += index(item, p, progress, model)
            answer, dest = respond(
                step,
                req,
                passages,
                model,
                {i.id: i.name for i in items},
                provider,
                history,
                progress,
                folder,
            )
            answers.append(answer)
            if dest:
                outputs.append(dest)
            elif (
                step.target
                or len(steps) > 1
                or tool in ("notes", "flashcards", "quiz", "translate")
            ):
                dest = folder / (tool.title() + "." + (step.target or "docx"))
                refs = answer["refs"]
                used = sorted(
                    set(
                        int(n)
                        for n in re.findall(r"\[(\d{1,6})\]", answer["text"])
                        if 0 < int(n) <= len(refs)
                    )
                )
                sources = "\n".join(
                    f"[{n}] "
                    + refs[n - 1]["name"]
                    + " · page/section "
                    + str(refs[n - 1]["page"])
                    for n in used
                )
                export(answer["text"] + "\n\n" + sources, dest, tool.title())
                outputs.append(dest)
        elif tool == "export":
            dest = folder / ("Export." + (step.target or "txt"))
            export(req.text, dest)
            outputs.append(dest)
        elif tool == "compare":
            if len(paths) != 2:
                raise Problem("Choose exactly two versions.")
            answer, report = compare(*map(full_text, paths), provider, req.ai)
            answers.append(answer)
            dest = folder / "Comparison.docx"
            export(report, dest, "Document comparison")
            outputs.append(dest)
        elif tool == "analyze":
            answers.append(dict(text=analyze(paths[0]), mode="Column check"))
        else:
            generated = convert(paths, folder, step, password)
            if tool == "ocr":
                for p in generated:
                    answers.append(
                        dict(
                            text=p.read_text("utf8"),
                            mode="OCR · check the text for errors",
                            editable=True,
                        )
                    )
            outputs += generated
        progress("Finished " + tool.replace("_", " "))
    if len(outputs) > 400 or sum(p.stat().st_size for p in outputs) > MAX * 4:
        raise Problem("Too much output. Select fewer files or pages.")
    if outputs and (any(s.archive for s in steps) or len(outputs) > 20):
        bundle = archive(outputs, root / "Results.zip")
        outputs = [bundle] if len(outputs) > 20 else outputs + [bundle]
        progress("Created ZIP archive")
    saved = []
    try:
        with Session() as db:
            current = db.scalar(select(Job).where(Job.id == job_id).with_for_update())
            if (
                not current
                or current.state != "processing"
                or current.expires <= time.time()
            ):
                raise Problem("Task cancelled or expired.")
            for p in outputs:
                item = make_file(user, p, p.name, job_id, job.expires)
                store(item, p)
                saved.append(item)
                db.add(item)
            db.flush()
            current.result = {"answers": answers, "outputs": [f.view() for f in saved]}
            current.state = "completed"
            current.steps = [*current.steps, "Files ready" if saved else "Answer ready"]
            db.commit()
    except Exception:
        for f in saved:
            remove(f)
        raise


def fail(job_id, message):
    with Session() as db:
        job = db.get(Job, job_id)
        if job and job.state in ("processing", "queued"):
            job.state = "failed"
            job.error = message
            db.commit()


if __name__ == "__main__":
    from .limits import apply_limits

    apply_limits()
    job_id = sys.argv[1]
    try:
        run(job_id, json.loads(sys.stdin.read()))
    except Problem as e:
        fail(job_id, str(e))
    except subprocess.TimeoutExpired:
        fail(job_id, "Conversion timed out. Try a smaller file.")
    except Exception as e:
        print(
            json.dumps(
                dict(event="conversion_error", job=job_id, kind=type(e).__name__)
            ),
            file=sys.stderr,
        )
        fail(
            job_id,
            "Could not process the file. Check the document, settings and installed converters.",
        )
