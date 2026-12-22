import io
import time
import zipfile

import pytest
from app.db import File, Job, Passage, Session
from app.main import app
from app.queue import cleanup
from app.storage import DATA, key
from docx import Document
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select


def upload(c, name, content):
    r = c.post("/api/files", files={"file": (name, content)})
    assert r.status_code == 200, r.text
    return r.json()["id"]


def task(c, ids, **kwargs):
    posted = c.post("/api/jobs", json=dict(files=ids, **kwargs))
    assert posted.status_code == 202, posted.text
    for _ in range(240):
        job = c.get("/api/jobs/" + posted.json()["id"]).json()
        if job["state"] not in ("queued", "processing"):
            return job
        time.sleep(0.15)
    raise AssertionError("Job did not finish")


def read_output(c, job, i=0):
    assert job["state"] == "completed", job
    result = c.get("/api/files/" + job["result"]["outputs"][i]["id"] + "/download")
    assert result.status_code == 200
    return io.BytesIO(result.content)


@pytest.mark.parametrize(
    "name,data,status",
    [
        ("a.pdf", b"not pdf", 400),
        ("x.png", b"broken", 400),
        ("e.txt", b"", 400),
        ("b.csv", b"\0\0\0", 400),
        ("q.docx", b"PK", 400),
        ("a.exe", b"hello", 400),
        ("big.txt", b"A" * 2200000, 413),
        ("t.json", b"nope", 400),
    ],
)
def test_invalid(client, name, data, status):
    assert client.post("/api/files", files={"file": (name, data)}).status_code == status


def test_auth_and_ownership(client):
    key = upload(client, "../../note.txt", b"guest notes")
    creds = dict(email="reader@example.test", password="an-example-passphrase")
    assert client.post("/api/register", json=creds).status_code == 200
    assert client.get("/api/files").json()[0]["name"] == "note.txt"
    with TestClient(app, headers={"X-Morphly": "web"}) as other:
        other.get("/api/me")
        for suffix in ("download", "preview"):
            assert other.get(f"/api/files/{key}/{suffix}").status_code == 404
        assert (
            other.post(
                "/api/jobs", json={"files": [key], "tool": "summary"}
            ).status_code
            == 404
        )
        assert other.delete("/api/files/" + key).status_code == 404
    client.post("/api/logout")
    assert client.get(f"/api/files/{key}/download").status_code == 404
    assert (
        client.post(
            "/api/login", json={**creds, "password": "wrong password"}
        ).status_code
        == 401
    )
    assert client.post("/api/login", json=creds).status_code == 200
    assert client.get(f"/api/files/{key}/download").content == b"guest notes"
    assert client.delete("/api/account").is_success
    assert client.get(f"/api/files/{key}/download").status_code == 404


def test_isolation_duplicates_and_limits(client):
    id = upload(client, "a.txt", b"notes")
    assert id == upload(client, "b.txt", b"notes")
    assert (
        client.post(
            "/api/jobs", json={"tool": "unsupported", "files": [id]}
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/jobs", json={"tool": "resize", "width": 99999, "files": [id]}
        ).status_code
        == 422
    )
    assert client.post("/api/jobs", json={"files": [id], "ai": True}).status_code == 400
    assert (
        client.post(
            "/api/jobs",
            headers={"origin": "https://external.example"},
            json={"files": [id]},
        ).status_code
        == 403
    )
    assert len(client.get("/api/files?limit=1").json()) == 1


def test_summary_to_word(client, samples):
    id = upload(client, "solar.pdf", (samples / "Solar-pilot.pdf").read_bytes())
    job = task(
        client,
        [id],
        prompt="Summarize this document and convert the summary into a Word file.",
    )
    doc = Document(read_output(client, job))
    assert len(doc.paragraphs) > 4
    assert job["steps"][-1] == "Files ready"
    assert client.get("/api/jobs").json()[0]["id"] == job["id"]
    assert client.delete("/api/files/" + id).is_success
    with Session() as db:
        assert not db.scalar(select(Passage).where(Passage.file == id))


def test_image_batch(client):
    ids = []
    for color in ("red", "blue"):
        buf = io.BytesIO()
        Image.new("RGB", (320, 160), color).save(buf, "PNG")
        ids.append(upload(client, color + ".png", buf.getvalue()))
    job = task(
        client,
        ids,
        prompt="Convert these images to WebP, resize them to 1080 pixels wide and put them into a ZIP file.",
    )
    with zipfile.ZipFile(read_output(client, job, -1)) as z:
        assert len(z.namelist()) == 2
        for name in z.namelist():
            im = Image.open(io.BytesIO(z.read(name)))
            assert im.size == (1080, 540) and im.format == "WEBP"


def test_citations_cleanup_and_abstention(client, samples):
    id = upload(client, "a.pdf", (samples / "Solar-pilot.pdf").read_bytes())
    job = task(client, [id], prompt="How much electricity was generated in June?")
    answer = job["result"]["answers"][0]
    assert "2,140" in answer["text"] and answer["refs"][0]["page"] == 2
    quote = answer["refs"][0]["quote"]
    assert "June" in quote
    assert client.get(
        f"/api/files/{id}/preview", params={"page": 2, "search": quote[:40]}
    ).json()["matches"] == [2]
    miss = task(client, [id], prompt="Who invented aeroplanes?")
    assert "couldn’t find" in miss["result"]["answers"][0]["text"]
    with Session() as db:
        f = db.get(File, id)
        path = DATA / key(f)
        f.expires = time.time() - 1
        db.get(Job, job["id"]).expires = f.expires
        db.commit()
    cleanup()
    assert not path.exists()
    with Session() as db:
        assert db.get(Job, job["id"]).state == "expired"
        assert not db.scalar(select(Passage).where(Passage.file == id))


def test_cancellation(client, monkeypatch):
    monkeypatch.setattr("app.main.enqueue", lambda *args: None)
    id = upload(client, "x.txt", b"hello")
    job = client.post("/api/jobs", json={"files": [id], "tool": "summary"}).json()
    assert job["state"] == "queued"
    assert (
        client.post("/api/jobs/" + job["id"] + "/cancel").json()["state"] == "cancelled"
    )


def test_failed_task(client):
    id = upload(client, "example.txt", b"Just a note")
    job = task(client, [id], tool="split")
    assert job["state"] == "failed" and not job["result"]


def test_three_outputs_without_key(client, samples):
    corpus = (samples / "Algorithms-lecture.txt").read_text()
    fid = upload(client, "notes.txt", corpus.encode())
    job = task(
        client,
        [fid],
        prompt="Make a 12-slide presentation, generate short notes and create 15 MCQs.",
    )
    assert job["state"] == "completed", job.get("error")
    from pptx import Presentation

    assert len(Presentation(read_output(client, job, 0)).slides) == 12
    assert "Arrays store a sequence of values" in "\n".join(
        p.text for p in Document(read_output(client, job, 1)).paragraphs
    )
    assert (
        sum(
            "Answer ·" in p.text
            for p in Document(read_output(client, job, 2)).paragraphs
        )
        == 15
    )


def test_saved_workflow_without_secret(client):
    payload = {
        "name": "Demo",
        "dark": True,
        "favourites": ["protect"],
        "workflows": {
            "protect": {
                "files": ["selection"],
                "tool": "protect",
                "password": "example-only",
            }
        },
    }
    assert client.put("/api/settings", json=payload).is_success
    prefs = client.get("/api/me").json()["prefs"]
    assert "password" not in prefs["workflows"]["protect"] and prefs["dark"]


def test_multi_file_lookup(client):
    one = upload(client, "notes.txt", b"Large blue whales live in the ocean.")
    two = upload(client, "notes2.txt", b"Late buses stop at the Riverside terminal.")
    job = task(client, [one, two], tool="chat", prompt="Which buses stop at Riverside?")
    answer = job["result"]["answers"][0]
    assert answer["refs"][0]["file"] == two and "Riverside" in answer["text"]
