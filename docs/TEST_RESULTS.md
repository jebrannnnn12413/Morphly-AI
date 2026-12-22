# Verification report

Run on 22 December 2026 in a Linux workspace. Sample inputs are synthetic. These measurements describe a development run on one machine.

## Dashboard and studio checks

The redesigned version passed all 54 backend tests in 21.25 seconds. The runner issued two deprecation warnings from the testing dependencies. Both frontends built successfully. The full application passed the mobile and desktop browser checks below, including registration, a saved batch workflow, document citations, Word export and the cube.

| New check | Result |
| --- | --- |
| Favorite preset | Starred PDF to Word and opened the specific tool from Favorites |
| PDF Studio | Moved page two to the front, duplicated it, rotated the copy, deleted a page, undid and redid the removal |
| PDF download | PyMuPDF read three pages with rotations of 0°, 90° and 0°. It found the June reading on both copies and the project overview on the final page. |
| Image Studio | Changed scale to 50% and quality to 63%, moved the comparison slider and decoded the exported 800 × 500 WebP with Pillow |
| Workspace transfer | Uploaded that WebP to the workspace and reopened it directly in Image Studio |
| Browser-only demo | Verified PDF editing, workspace transfer in both directions, WebP size feedback, cited search and recent files on the preview build |

## Original release checks

| Check | Result |
| --- | --- |
| Fresh Python 3.12 virtual environment and `pip install -r backend/requirements-dev.txt` | Passed |
| `python -m pytest -q --durations=5` | 54 passed, zero skipped or failed, 14.42 s |
| `ruff check backend scripts` | Passed |
| Node 24, `npm ci`, `npm run check` and `npm run build` | Passed, static export produced |
| Playwright mobile | Passed mobile menu and navigation, plus width checks at 360, 390, 768 and 1024 CSS pixels |
| Playwright desktop | Passed real PDF upload, local search, source jump to page two, DOCX download and content check, keyboard palette, refresh and theme change |
| Three.js | Chromium rendered the puzzle using software WebGL. Turn, undo, solved state, scramble and inverse-history solve passed. |
| Second browser workflow | Registration, changed loan period, workflow replay, two separate conversion jobs, ZIP creation and sign-out passed. |
| Worker integration | Direct PostgreSQL 16.2, Redis 6.2.14 and RQ 2.12.0 run. Alembic initialized the schema, RQ processed a PDF query, FAISS returned the expected third page and the job completed. |
| Office renderer | Rendered the 12-slide local study deck with LibreOffice and reopened the PDF. Page count was 12. |
| Local retrieval smoke test | The first result matched the labeled page for six of six questions about one three-page PDF. |

The final clean pytest run reported one dependency deprecation warning about the Starlette test client's HTTP transport. It did not affect test outcomes. Provider tests use controlled transport responses to check request formatting, allowlisting and failure paths. They do not measure model quality.

## Selected output checks

- Source-based multi-step planning returned a 12-slide PPTX, a Word notes document and a second Word document with 15 answers. Tests reopen them with python-pptx and python-docx.
- The image workflow decoded both 1,080 × 540 WebP files inside the downloaded archive.
- The PDF tests reopened protected and unlocked copies, selected and reordered pages, checked text, inspected rotation and read table cells back from Excel.
- Tesseract recovered the month from a printed scan and generated a PDF with selectable text.
- A second session was denied another user's preview, download, task and deletion. Cleanup removed expired bytes and vectors.

## Single-run converter benchmarks

The benchmark times a direct converter call on local disk. It excludes upload, queue wait, browser time and process startup. A positive size change means the output was larger.

| Fixture | Conversion | Time | Input | Output | Change |
| --- | --- | ---: | ---: | ---: | ---: |
| Meter scan | PNG → WebP | 96.9 ms | 66,794 B | 40,492 B | −39.4% |
| Solar pilot | PDF → editable DOCX | 22.6 ms | 8,010 B | 37,150 B | +363.8% |
| Energy log | CSV → XLSX | 56.4 ms | 61 B | 5,064 B | +8,201.6% |

Run `python scripts/benchmark.py` to repeat the measurements. Container formats have fixed overhead. A small CSV growing when wrapped in XLSX is expected. These observations cannot predict throughput or compression on other files.

## Still unverified

No live Gemini, Ollama, Sentence Transformers model, rembg weights, Google login, SMTP delivery or S3 bucket was available for end-to-end checks. Compose YAML was parsed locally. Docker, GitHub Actions, a public deployment, native Windows and real phone hardware were not run. The suite is not a security audit, accessibility certification or load test.

