# Morphly API

The API and UI share an origin. See [OpenAPI JSON](http://localhost:8000/openapi.json) and [interactive docs](http://localhost:8000/docs) after starting the server. For interactive writes, use the example below. The middleware requires `X-Morphly: web` on mutating requests, including those initiated by a documentation client.

## End-to-end example

Run this script with the project's Python environment from the repository root. It starts a guest session, uploads one sample, waits for the real job and saves an output to a fresh directory.

```python
from pathlib import Path
from tempfile import mkdtemp
import time
import httpx

with httpx.Client(base_url="http://localhost:8000/api/", headers={"X-Morphly":"web"}) as c:
    c.get("me").raise_for_status()
    path = Path("sample_files/Solar-pilot.pdf")
    with path.open("rb") as f:
        r = c.post("files", files={"file":(path.name, f, "application/pdf")})
    fid = r.raise_for_status().json()["id"]
    task = {"files":[fid], "tool":"auto", "prompt":"Summarize this into a Word document", "ai":False}
    job = c.post("jobs", json=task).raise_for_status().json()
    while job["state"] in ("queued", "processing"):
        time.sleep(0.75)
        job = c.get("jobs/"+job["id"]).raise_for_status().json()
    if job["state"] != "completed":
        raise RuntimeError(job["error"] or job["state"])
    out = job["result"]["outputs"][0]
    dest = Path(mkdtemp()) / "Summary.docx"
    dest.write_bytes(c.get("files/"+out["id"]+"/download").raise_for_status().content)
    print(dest)
```

## Endpoints

Prefix the following paths with `/api`. Use the same cookie jar throughout.

| Method and path | Purpose |
| --- | --- |
| `GET /health` | Database readiness |
| `GET /me` | Start a guest session or retrieve account, provider, limits and target formats |
| `POST /register`, `POST /login` | JSON email and password. Registration requires ten characters or more. |
| `POST /logout`, `DELETE /account` | Revoke the current session or remove the account and stored files |
| `POST /forgot`, `POST /reset` | Request a reset email or supply a signed token and new password |
| `GET /google`, `GET /google/callback` | Optional Google sign-in redirect and callback |
| `PUT /settings` | Replace profile name, theme, favourites and workflow preferences |
| `POST /files` | Multipart field `file`. Returns metadata and optionally `duplicate`. |
| `GET /files` | Newest first. `offset` and `limit` support pagination up to 200. |
| `GET /files/{id}/preview` | Supply `page`, `search`, `picture` or `thumb`. Returns JSON or a PNG render. |
| `GET /files/{id}/download` | Owner-checked binary attachment |
| `DELETE /files/{id}` | Remove an input or output. The client must ask for confirmation. |
| `POST /jobs` | Start a task and return HTTP 202. Provide `files` and a `tool` or `prompt`. |
| `GET /jobs`, `GET /jobs/{id}` | Paginated history with limit up to 100, or a single job |
| `POST /jobs/{id}/cancel` | Cancel a queued or processing task |
| `GET /events` | SSE snapshots of recent IDs, states and modification times |

## Request examples

```json
{"files":["FILE_ID"],"tool":"convert","target":"docx"}
```

```json
{"files":["A","B"],"tool":"convert","target":"webp","width":1080,"quality":80,"archive":true}
```

```json
{"files":["FILE_ID"],"tool":"extract_pages","pages":"1,3-5"}
```

```json
{"files":["A","B"],"tool":"chat","prompt":"Which agreement has a longer loan period?","ai":true}
```

`ai` defaults to false. A true value allows the configured provider to receive data. Supply passwords only in the dedicated `password` field of an `unlock` or `protect` request. Never put a password into chat or a saved workflow.

Validation failures can return 400, 413 or 422. A missing, expired or inaccessible resource returns 404. Requests above the process rate limit receive 429. A job can be accepted and later fail. Inspect `state`, `steps`, `error` and `result` before downloading. Retrying submits a new request with the original parameters. A model call may incur another charge.

