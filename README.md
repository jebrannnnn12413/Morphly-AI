<p align="center"><img src="frontend/public/mark.svg" width="64" alt="Folded M"></p>

# Morphly AI

**Your files. Any format. Just ask.**

[**Launch the live demo**](https://jebrannnnn12413.github.io/Morphly-AI/) · [PDF Studio](https://jebrannnnn12413.github.io/Morphly-AI/#pdfstudio) · [Image Studio](https://jebrannnnn12413.github.io/Morphly-AI/#imagestudio) · [Run the full app](DEPLOYMENT.md)

[![Project checks](https://github.com/jebrannnnn12413/Morphly-AI/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/jebrannnnn12413/Morphly-AI/actions/workflows/test.yml)

A file workspace for converting documents, searching source material and turning lectures into editable study aids. Run it locally without creating an account. A configured Gemini or Ollama provider adds generated answers and structured tool selection.

**Try it in 30 seconds.** Open the demo, click **Try sample** and select the citation beside **2,140 kWh**. Morphly takes you to the meter reading on page two of the sample report.

[![Morphly dashboard with a file drop area, tool categories and shortcuts](docs/landing.png)](https://jebrannnnn12413.github.io/Morphly-AI/)

The [browser demo](demo/) processes files in the current tab. It uses keyword search and source excerpts. Download anything you want to keep before you reload. The [full application](DEPLOYMENT.md) adds Python processing, accounts, OCR, retrieval and optional Gemini or Ollama generation.

## Try the new dashboard

Use **Ctrl or Cmd + K** to search for a tool, or browse by file type. Star a shortcut such as PDF to Word to keep its specific output format in Favorites. The Paste button takes text or an image from the clipboard.

| Studio | Try it | What to check |
| --- | --- | --- |
| [PDF Studio](docs/pdf-studio.png) | Choose Try sample, move the second page first, duplicate it and rotate the copy. | Download the PDF. The first two pages have the same content and different orientations. Use Undo or Redo to adjust the order. |
| [Image Studio](docs/image-studio.png) | Choose Try sample, select 50% and drag the divider. | Compare sizes and download an 800 × 500 WebP, JPEG or PNG. |

Both studios run in the browser. **Upload to workspace** sends the edited copy to your Morphly server for further processing. Save the result before navigating away. A workspace PDF or photo can also open directly in its studio.

PDF Studio supports unlocked documents up to 100 total pages. Export copies page contents, so document-level bookmarks, form behavior and digital signatures may change or disappear. Image Studio handles still images. It flattens animation and drops original metadata. JPEG uses a white background for transparency.

## Try it in two minutes

Open the app, choose one of the included samples, then try these requests.

| Input | Command | What to check |
| --- | --- | --- |
| [Solar pilot](sample_files/Solar-pilot.pdf) | How much electricity was generated in June? | Click the first citation to open page 2 and check the value against the sentence. |
| [Algorithms lecture](sample_files/Algorithms-lecture.txt) | Make a 12-slide presentation, generate short notes and create 15 MCQs. | Open the PPTX, notes and quiz separately. Local mode builds fill-in-the-blank exercises from real sentences. |
| [Scan](sample_files/Meter-scan.png) | Extract the text | With Tesseract installed, correct the OCR and export to DOCX. |
| [First agreement](sample_files/Equipment-v1.docx) and [revision](sample_files/Equipment-v2.docx) | Compare these documents | Check the changed loan period and receipt requirement. Download the report. |
| [Energy log](sample_files/Energy.csv) | Identify missing values | Look for one missing reviewer. Try the Excel chart tool. |

## Problem and goals

A student reviewing a scanned handout might need a text extractor, a converter, an AI chat window and a slide editor. Switching tools creates extra copies and loses the connection between an answer and its source. Morphly keeps the input, operation history, citations and downloads together.

The design has three priorities. Keep originals intact. Keep routine tasks usable without model access. Make every generated result easy to inspect.

![Document workspace with a cited result](docs/workspace.png)

## What's inside

- Guest sessions, email registration, profile settings, favourites, saved workflows, file history and deletion.
- A Next.js interface with drag and drop, themes, document search, page thumbnails, zoom, a resizable assistant and Ctrl or Cmd + K.
- Background jobs, live status events, cancellation, explicit retries and separate output files. Batch mode schedules independent jobs.
- Local OCR, vector ranking, keyword search and extractive summaries. A hosted or self-managed language model can write grounded answers, translate, plan actions and generate study material.
- An optional, lazy-loaded WebGL cube. Drag a tile to rotate a layer. Drag the background to orbit. An inverse move history supports undo and auto-solve.

[Dark workspace](docs/dark.png) · [Mobile view](docs/mobile.png) · [Cube](docs/cube.png) · [Feature checklist](FEATURES.md)

## Run locally

**Windows** — install 64-bit Python 3.12 with the Python launcher. Extract the entire release ZIP. Open the project in VS Code, open a PowerShell terminal and run `.\start.cmd`. The ZIP includes a built UI. A fresh Git checkout requires Node.js 24 and npm for the first build. The startup script creates the virtual environment, initializes local secrets, installs Python packages, upgrades the database and starts FastAPI.

**Linux or macOS** — from the project root, with Python 3.12 and Node 24 available, use these commands.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python scripts/configure.py
python -m pip install -r backend/requirements.txt
cd frontend
npm ci
npm run build
cd ../backend
python -m alembic upgrade head
python -m uvicorn app.main:app --no-access-log
```

Open [localhost:8000](http://localhost:8000). The FastAPI process serves the compiled Next.js interface. Running the UI by itself will leave API requests disconnected. Install LibreOffice for native Office conversions, Tesseract for scans and Cairo for SVG input. See [the full Windows guide](DEPLOYMENT.md) for installation, Docker and troubleshooting.

### Docker

```bash
python scripts/configure.py
docker compose up --build
```

Compose starts PostgreSQL, Redis, the API and an RQ worker. Use `docker compose down` to stop them. Named volumes retain the database and output files. Compose is provided for local deployment. Its services were exercised directly in the test environment, which lacked a Docker daemon.

## Architecture and technology

```mermaid
flowchart TD
  UI["Next.js and TypeScript"] -->|REST| API["FastAPI"]
  API -->|SSE| UI
  API --> DB["SQLite or PostgreSQL"]
  API --> Q["Local queue or Redis and RQ"]
  Q --> W["Job supervisor"]
  W --> P["Isolated task process"]
  P --> DB
  P --> Files["Local files or S3"]
  API --> Files
  P --> R["Text extraction and FAISS"]
  R --> L["Optional Gemini or Ollama"]
  P --> C["Document and image converters"]
```

| Layer | Choice |
| --- | --- |
| UI | React, Next.js static export, TypeScript, Tailwind CSS and custom styles, Motion, Lucide, React Dropzone, TanStack Query, Three.js |
| API | Python 3.12, FastAPI, Pydantic, SQLAlchemy, Alembic |
| Media | PyMuPDF, Pillow, LibreOffice, python-docx, python-pptx, openpyxl, Tesseract, CairoSVG |
| Intelligence | FAISS, scikit-learn, optional Sentence Transformers, Gemini Interactions API or Ollama chat |
| Jobs | Local process supervisor for easy setup, Redis and RQ for separate workers |
| Storage | SQLite and a private directory by default, PostgreSQL in Compose, optional S3-compatible bucket |

### Configuration

Run `python scripts/configure.py` once. Set optional values in the root `.env` and restart the API and workers. Never commit it.

| Variable | Default or purpose |
| --- | --- |
| `DATABASE_URL`, `REDIS_URL` | Empty uses SQLite and a local job executor. Compose overrides both. |
| `STORAGE_PATH`, `MAX_UPLOAD_SIZE` | Root data directory and 25 MiB per upload |
| `GUEST_HOURS`, `FILE_RETENTION_HOURS` | 1 hour for new guest uploads and 168 for signed-in uploads |
| `SECRET_KEY`, `POSTGRES_PASSWORD` | Generated locally. Keep stable across restarts. |
| `GEMINI_API_KEY`, `AI_MODEL` | Server-side Gemini key and `gemini-3.8-flash` |
| `OLLAMA_URL`, `OLLAMA_MODEL` | Optional server URL and locally installed model. Gemini takes priority when both are set. |
| `EMBEDDING_MODEL` | `local` uses word and phrase hashing. A configured Sentence Transformers model enables neural semantic similarity. |
| `JOB_TIMEOUT`, `WORKERS`, `MAX_AI_CALLS` | 300 seconds, two local slots, 16 logical provider calls per job |
| `SAMPLES_ONLY`, `AI_REQUIRE_LOGIN` | Optional restrictions for a demo |
| `APP_URL`, `SECURE_COOKIE` | External origin and secure cookies for HTTPS deployments |

### Conversion matrix

The API returns the runtime target list in `GET /api/me`. Some libraries depend on system codecs.

| Input | Output | Fidelity |
| --- | --- | --- |
| PDF | DOCX, TXT, PPTX, XLSX, PNG, JPG, WebP | Word extracts text with page breaks. PowerPoint conversion uses page images. Excel needs detectable tables. |
| DOCX, DOC | PDF, plus TXT from DOCX and DOCX from DOC | PDF uses LibreOffice. Fonts and pagination can vary. |
| PPT, PPTX | PDF, plus PPTX from PPT and TXT from PPTX | Native Office conversion or text extraction |
| RTF | DOCX, PDF | Simple RTF only |
| TXT, Markdown, HTML | PDF, DOCX, plus Markdown or plain text as applicable | Text reflow with basic headings and lists. HTML scripts, styles and external resources are discarded. |
| XLSX | CSV, JSON, TXT, PDF | CSV and JSON read the first sheet. Formulas use cached results. |
| CSV, JSON | XLSX, CSV ↔ JSON, TXT, PDF from CSV | UTF-8 CSV and flat JSON records work best. |
| Raster images, restricted SVG | Compatible raster formats, PDF, OCR text | JPEG, PNG, BMP, GIF, TIFF, ICO, WebP and available HEIC or AVIF codecs. First frame only. |
| Answer or edited OCR | PDF, DOCX, TXT, Markdown | Reflowed text. Review complex scripts and typography. |

PDF operations include merge, split, compression, page rotation, extraction, deletion, ordering, numbering, watermarking, embedded images, searchable scans and password protection. Unlock requires the correct password. Image tools include resize, crop, rotate, quality, grayscale, metadata removal and optional background removal.

### How retrieval and the agent work

1. The API resolves selected files against the current session. Each task works on private copies.
2. Local rules or a model-generated JSON plan select validated tools. The planner sees the command and extensions only. Every step reads the selected inputs. Combined resize, conversion and archiving share one operation.
3. Retrieval extracts PDF pages, slides, worksheets or logical text sections. It runs OCR when needed and stores overlapping chunks with page metadata and vectors.
4. A question builds a FAISS index from the selected passages, combines similarity with keyword coverage and retrieves up to six matches. Local mode returns excerpts. With AI enabled the model receives the retrieved evidence and relevant recent history. Long summaries use all sections in groups.
5. Citation buttons navigate to the original page or section. Check generated claims against the sources. Results are stored separately for preview and download.

### Data and API

The database has accounts, sessions, files, passages and jobs. Preferences are account JSON. Job records store validated requests, steps and results. File records contain metadata and expiry times. Bytes live outside the database. Passage rows reference files with cascading deletion.

Interactive API schema is available at [Swagger UI](http://localhost:8000/docs). Use a cookie jar. Every mutating request requires `X-Morphly: web`. See [API.md](docs/API.md) for a full example.

### Security and boundaries

Passwords use Argon2. A session cookie identifies a random server-side session. Operations, previews and downloads are scoped by owner and expiration. Upload paths use random IDs. The server checks file contents and applies size, page, pixel and expanded-package limits. Password tools pass PDF passwords via a private process pipe. Expired rows are hidden on access and the cleanup sweep runs every minute. Saved prompts and exported copies can outlive individual tasks.

Use synthetic files for demonstrations. Local processing runs on the server. Enabling hosted AI shares prompts and relevant evidence with the provider, including potentially all sections for summaries or translation. Native parsers are a trust boundary. Additional isolation, scanning, quotas and monitoring are needed before accepting arbitrary public uploads. Review the [OWASP upload guide](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) and [PyMuPDF licensing options](https://pymupdf.readthedocs.io/en/latest/about.html#license-and-copyright) before a production release.

## Verification and next steps

```bash
python -m pip install -r backend/requirements-dev.txt
python -m playwright install chromium
cd backend
python -m pytest -q
cd ../frontend
npm ci
npm run check
npm run build
cd ..
python scripts/browser_test.py
python scripts/benchmark.py
```

The browser script starts a temporary database and server and refreshes the screenshots in `docs/`. [Test results](docs/TEST_RESULTS.md) describe what was exercised. Remaining work includes broader multilingual evaluation, a live provider benchmark, hardened converter isolation and a full container deployment test.

[Architecture](ARCHITECTURE.md) · [Code walkthrough](CODE_WALKTHROUGH.md) · [Interview guide](INTERVIEW_GUIDE.md) · [Resume bullets](RESUME.md) · [Deployment](DEPLOYMENT.md)

