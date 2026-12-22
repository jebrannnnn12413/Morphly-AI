# Run Morphly AI in VS Code

## Option A · Windows quick start

1. Install 64-bit [Python 3.12](https://www.python.org/downloads/) with the Python launcher. Install [VS Code](https://code.visualstudio.com/) and its Python extension.
2. Extract the ZIP into a writable folder such as `C:\Projects\Morphly-AI`. Open that folder using **File → Open Folder**. You should see `start.cmd`, `frontend` and `backend` together.
3. Select **Terminal → New Terminal**. In PowerShell run the following command.

```powershell
.\start.cmd
```

4. Wait for the Uvicorn startup message. Visit [http://localhost:8000](http://localhost:8000). Keep the terminal open. Press Ctrl+C to stop.
5. Start with `sample_files\Solar-pilot.pdf`. Ask “How much electricity was generated in June?” and click [1] in the reply. Page two should show 2,140 kWh.

The ZIP includes a compiled frontend for this path. The script installs project dependencies in `.venv`. It preserves any existing configuration. A Git clone omits compiled output. Install [Node.js 24](https://nodejs.org/) with npm if you cloned the code or want to edit React.

## Option B · Manual commands

Start in the root folder. These PowerShell commands call the virtual environment directly, so no activation policy change is necessary.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe scripts\configure.py
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Set-Location frontend
npm.cmd ci
npm.cmd run check
npm.cmd run build
Set-Location ..\backend
..\.venv\Scripts\python.exe -m alembic upgrade head
..\.venv\Scripts\python.exe -m uvicorn app.main:app --no-access-log
```

Choose `.venv\Scripts\python.exe` via **Python: Select Interpreter** in VS Code. Rebuild the frontend after a React change. Restart Uvicorn after changing environment variables. The backend mounts `frontend/out` when it starts.

### Optional native tools

- [LibreOffice](https://www.libreoffice.org/download/download-libreoffice/) handles DOC and Office layouts. If `soffice` is unavailable in the terminal, set `SOFFICE=C:/Program Files/LibreOffice/program/soffice.exe` in `.env`. Install fonts used by your documents.
- [Tesseract](https://tesseract-ocr.github.io/tessdoc/Installation.html) handles image and scanned PDF text. Include its install folder in PATH. Restart VS Code and run `tesseract --list-langs`. The default is `eng`. Add Hindi language data before using `OCR_LANG=eng+hin`.
- CairoSVG requires native Cairo. Use the supplied Linux container for SVG if a Windows Cairo library is unavailable.
- Background removal is optional. Install it inside the same environment with `.\.venv\Scripts\python.exe -m pip install "rembg[cpu]"`. The first run can require model downloads and more RAM. Test that model in the worker before enabling it for users.

### Database setup

Local runs use `data/morphly.db` and generated blob names under `data/`. There is no database service to start. `alembic upgrade head` initializes the schema. For a separate PostgreSQL deployment create a private database and a dedicated role. For example, as a database administrator in psql use the following.

```sql
CREATE ROLE morphly LOGIN;
\password morphly
CREATE DATABASE morphly OWNER morphly;
```

Set `DATABASE_URL=postgresql+psycopg://morphly:URL_ENCODED_PASSWORD@localhost:5432/morphly`. Run the Alembic command again in `backend`. Changing the URL selects a new database. It does not copy existing records. Keep the same storage location across API and worker deployments.

### Configure Gemini

1. Create a server-side key in [Google AI Studio](https://aistudio.google.com/apikey). Set a provider budget and review the terms for the content you plan to process.
2. In the root `.env`, put the key after `GEMINI_API_KEY=` and set `AI_MODEL=gemini-3.8-flash`. Never use a `NEXT_PUBLIC_` variable for it.
3. Restart the server and workers. Upload a sample, enable **Use Gemini** and ask a question. Check the provider label, citations and execution steps. A real request can use paid quota.
4. The planner sends your command and selected extensions. Document chat sends matching text and recent history. Whole-document tasks can send all sections. `store=false` requests a stateless interaction. It does not establish a promise about the provider's overall retention policy.

The Interactions request format follows the [official model page](https://aistudio.google.com/docs/models/gemini-3.8-flash), [structured outputs guide](https://aistudio.google.com/docs/structured-output) and [Interactions guide](https://aistudio.google.com/docs/interactions-overview). If access is refused, check the provider account, model and billing. For quota errors, wait, retry or turn off the provider. Ordinary conversions work without a key.

### Local generation and embeddings

With [Ollama](https://ollama.com/) installed, run `ollama pull llama3.2` and start the Ollama service. Leave `GEMINI_API_KEY` empty. Set `OLLAMA_URL=http://127.0.0.1:11434` and `OLLAMA_MODEL=llama3.2`. Use a model that supports structured JSON. The URL must be reachable from the worker. A container's loopback address refers to that container. A remote Ollama URL sends data to that server.

For neural semantic retrieval run these commands from the root on Windows.

```powershell
.\.venv\Scripts\python.exe -m pip install sentence-transformers
.\.venv\Scripts\python.exe -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('sentence-transformers/all-MiniLM-L6-v2')"
```

Set `EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2`. Restart the worker. The first download needs network access and storage. Each task process initializes its own model. Allow additional memory and startup time. For Docker, add the optional packages to the image and prefetch weights into a directory accessible to the worker. Set `EMBEDDING_MODEL=local` for the lightweight default. It provides lexical vectors with a corpus-derived similarity signal on larger selections.

## Option C · Docker Desktop

Install Docker Desktop with Linux containers. From the project root, use the following commands.

```powershell
py -3.12 scripts\configure.py
docker compose config --quiet
docker compose up --build
```

The configuration script fills two random secrets in `.env`. Keep these values between runs. Compose supplies the container database URL, Redis URL and storage path. Connect at [localhost:8000](http://localhost:8000). In another terminal, use `docker compose ps` and `docker compose logs -f api worker`. Run `docker compose up -d --scale worker=2` for two worker containers if memory permits. Stop with `docker compose down`. Avoid deleting the volumes if you need saved workspaces.

For a manually managed Linux worker, install the same dependencies as the API, export the same database and storage settings, set `REDIS_URL=redis://localhost:6379/0` and `SECRET_KEY` on both processes and run `rq worker --url redis://localhost:6379/0 morphly` from `backend`. Use the local executor for native Windows development.

## Optional connected services

| Service | Configuration and verification |
| --- | --- |
| Google login | Provide `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Register the exact redirect URI `APP_URL/api/google/callback` with the provider. A verified email is required. Existing password accounts are kept separate. |
| Reset email | Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `SMTP_FROM` for a STARTTLS server. Set `APP_URL` to the correct origin. Check receipt with a test account. Reset links expire in 15 minutes. |
| S3-compatible storage | Set `S3_BUCKET`, optional `S3_ENDPOINT`, region and standard AWS credentials or a workload role. Use a private bucket with object access scoped to this application. Configure lifecycle cleanup for old versions. Test upload, preview, download and deletion together. Existing local files are not migrated automatically. |

## A small public portfolio demonstration

1. Use a Linux host with Docker, a private PostgreSQL database and Redis. Start in a separate staging environment with a fresh volume. Keep database and queue ports private.
2. Set `SAMPLES_ONLY=1`, `MAX_UPLOAD_SIZE=5`, `GUEST_HOURS=1`, `FILE_RETENTION_HOURS=24` and `MAX_AI_CALLS=4`. Sample mode checks exact file digests and extensions against `sample_files`. The landing report can run without any personal uploads. Users can still type arbitrary prompts and edited export text. Use a separate host and no personal data.
3. Leave hosted AI off for an unrestricted demo. For a supervised session use `AI_REQUIRE_LOGIN=1`, restrict access at your proxy and enforce provider-level spending and rate limits. Self-registration alone is insufficient for budget control. Logical requests can make a second HTTP attempt after transient errors.
4. Put a TLS reverse proxy in front of port 8000. Set `APP_URL=https://your-domain` and `SECURE_COOKIE=1`. Pass the Host header, disable proxy buffering on `/api/events`, cap request bodies and avoid query-string logs. Limit concurrent connections and requests at the edge. Trust forwarded headers only from the proxy.
5. Test the sample and verify a second browser profile cannot read the first session's files. Check cleanup, disks, logs, job duration, queue depth, backups and spending alerts. Add storage quotas, antivirus checks, a dedicated sandbox with restricted egress for native parsers, and a security review before opening arbitrary uploads.

## Troubleshooting

| Symptom | Next check |
| --- | --- |
| Root URL returns 404 | Build the UI and restart FastAPI. Check that `frontend/out/index.html` exists. |
| Task stays queued | If `REDIS_URL` is set, confirm that an RQ worker listens on `morphly`. Clear the URL for local mode. |
| Office conversion fails | Verify the executable path and installed Writer, Calc and Impress components. |
| An answer looks incomplete | Check the cited page, scan quality and OCR language. Try a specific search term or a configured semantic model. |
| WebGL unavailable | Enable WebGL 2 in a compatible browser. File processing works independently. |
| Session missing over HTTP | Local HTTP requires `SECURE_COOKIE=0`. Keep secure cookies enabled on HTTPS. |
| Demo rejects a file | In sample mode use the exact bundled file. To test your own documents, use a private instance with `SAMPLES_ONLY=0`. |

