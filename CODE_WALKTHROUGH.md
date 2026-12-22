# Read the code in this order

Start with one realistic task. Upload `Solar-pilot.pdf`, convert it to DOCX and open the result. Then ask about June electricity generation. Both interactions share the same upload, job, authorization and download code.

## Repository map

| Location | Responsibility |
| --- | --- |
| `frontend/app/` | Next.js entry point, metadata, Inter font and responsive theme variables |
| `frontend/lib/App.tsx` | Client state, navigation, upload handling, task submission, session fetch, live updates and keyboard shortcuts |
| `frontend/lib/api.ts` | HTTP wrapper, domain types, format lists, display labels and sample text |
| `frontend/components/Art.tsx` | Brand and file illustrations |
| `Landing.tsx`, `Workspace.tsx` | Public experience, navigation, file selection, settings and saved workflows |
| `FolderArt.tsx`, `Toolbox.tsx` | Animated folder, categories, named presets, search and favorites |
| `Studios.tsx` | In-browser PDF page arrangement and image compression with side-by-side previews |
| `Auth.tsx` | Registration, login and conditional email reset forms |
| `Preview.tsx` | Page controls, text selection, search, thumbnails, reordering and source focus |
| `Controls.tsx` | Contextual parameters, provider opt-in and per-input job scheduling |
| `Results.tsx` | Status timeline, source links, OCR editing, comparison, exports and downloads |
| `Puzzle.tsx`, `cube.css` | Dynamically imported Three.js puzzle and processing panel |
| `frontend/public/` | Brand mark served by the app |
| `backend/app/main.py` | FastAPI routes, validation boundary, SSE, lifecycle and frontend mount |
| `config.py`, `limits.py` | Environment defaults and optional process limits |
| `auth.py` | Session tokens, password hashing, OAuth, preferences and reset links |
| `db.py`, `storage.py` | ORM tables, scoped lookups, storage keys, filesystem and S3 operations |
| `schema.py` | Tool allowlist and Pydantic parameter validation |
| `queue.py`, `runner.py` | Queue selection, atomic claim, worker supervision, execution and cleanup |
| `backend/app/converters/` | Registry, validation, transformations, extraction and document builders |
| `backend/app/ai/` | Planner, model client, indexing, retrieval, study exercises and answers |
| `backend/migrations/` | Alembic environment and first schema revision |
| `backend/tests/` | API, conversion and AI contract tests |
| `scripts/` | Environment initialization, sample creation, Playwright checks and small benchmarks |
| `sample_files/` | Synthetic material suitable for a public demo |
| `docs/` | Application screenshots, results and HTTP examples |
| `Dockerfile`, `docker-compose.yml` | Frontend build and Linux runtime with database, queue and worker |
| `.github/workflows/test.yml` | CI checks for pushes and pull requests |

## Trace a studio edit

**PDF Studio** reads pages with PDF.js in a worker. Each thumbnail refers to a source file, page number, additional rotation and unique ID. A change produces a new page list. The undo stack holds up to 24 earlier lists, which share the same thumbnail strings and original files. Export uses pdf-lib to copy source pages in their new order. It keeps the page text selectable.

**Image Studio** draws the source at the chosen resolution in a canvas and encodes a blob. This is both the preview and the file the user downloads. The size comparison uses the actual byte counts. A short delay avoids encoding every slider tick, and results from superseded requests are ignored. The browser releases object URLs when replaced.

A studio download is local. Upload to workspace passes the new file through the same file validation and access checks as a normal upload.

## Trace an upload

1. `UploadBox` accepts a drop or opens the shared file input. `upload` creates a multipart body and sends the file to `POST /api/files`.
2. `current` resolves a hashed session token. `GET /api/me` initializes a guest if needed. The server gets the account from the cookie, never from a supplied owner field.
3. `upload` copies bounded blocks into a temporary file. `validate` in `inspectors.py` checks the file using the right parser. For Office documents it inspects package entries and expansion sizes.
4. `make_file` calculates size and digest. A duplicate in this user's originals returns the existing file. Otherwise `store` copies bytes to the configured store under a generated ID.
5. `Preview` loads page metadata. For PDFs it requests a rendered page from the API. This keeps the parser and citation coordinates on the same side of the application.

## Trace a conversion

`Controls` builds a typed request. `submit` checks ownership, limits and expiry, and commits a queued job. `enqueue` chooses the local executor or RQ. `perform` uses a conditional database update so duplicate deliveries do not both run. The supervisor launches `python -m app.runner`. The browser can close while this continues.

Inside `run`, each file is authorized again and copied into a task folder. `plan` returns one or more `Options` objects. `registry.convert` chooses an implementation using the tool and extensions.

| Module | Key functions |
| --- | --- |
| `inspectors.py` | `validate`, `pdf`, `svg_data`, `read_image` reject invalid inputs or prepare trusted representations |
| `extract.py` | `pages`, `raw_pages`, `full_text`, `ocr` and `raster` normalize content |
| `documents.py` | `office` launches LibreOffice with a temporary profile. `editable_doc` produces page-separated text. `export` writes text documents. |
| `images.py` | `transform` applies dimensions, crop and effects. `image_pdf` combines images. |
| `pdfs.py` | `selected` converts page ranges into zero-based indices. `edit_pdf`, `merge` and `searchable` create new PDFs. |
| `data.py` | `rows`, `table_file`, `workbook` and `analyze` handle tabular records and missing cells. |
| `slides.py` | `page_deck` preserves appearance as images. `deck` builds native text boxes and notes. |
| `registry.py` | `TARGETS` drives format discovery. `archive` wraps multiple outputs in a ZIP. |

The runner publishes generated files with new IDs. `progress` writes meaningful steps. `events` streams status changes. `JobCard` reads completed results and displays actual size changes. For a download, `need` verifies ownership and expiry again.

## Trace a question

A request in automatic mode reaches `ai/planner.py`. `rules` handles supported phrases. When opted in, `Provider.ask` can instead request validated plan JSON. Treat a plan like form input. Reject unknown tools and invalid values.

`ai/retrieval.py` creates or reuses the selected files' chunks. `encode` returns normalized vectors. `retrieve` blends FAISS similarity, term coverage and optional latent similarity. `respond` in `answers.py` takes a different path for whole-document tasks. It can call a provider, select local sentences, or ask `study.py` for extractive slides, quizzes and cards. `past` retrieves recent messages with the same owner and file set. The answer includes references that `Results` maps back to `Preview`.

For a debugger walkthrough, put breakpoints in `main.submit`, `queue.perform` and `runner.run`. The last function runs in a child process. For a simpler stepping exercise, run a converter test directly in VS Code. Inspect `selected("1,3-4", 5)` and follow the return value into `doc.select`.

## Trace a cube turn

`createCube` builds 27 rounded cubies. A sticker drag picks a face normal, projects two tangents into screen space and chooses a turn axis. The pieces in one layer temporarily share a parent. At 90 degrees the children reattach and their positions and rotation matrices snap to the integer lattice. A solved check groups stickers by their outward normals. Undo and auto-solve replay inverse turns. Best times are local to the browser.

## Extend one feature safely

For another image format, first verify that Pillow can both read and write it. Update the accepted extension and registry, add a round-trip test that checks decoded pixels or dimensions, then update the UI image list and conversion matrix. For a new action, add a validated name, implement its handler, add a manual control and test failure cases before exposing the action to the planner.

