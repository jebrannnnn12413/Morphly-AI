# Implementation checklist

**Tested** means an automated check or a recorded manual exercise covered the listed path. **Implemented** means code is present with limited verification. **Conditional** means configuration, external services or optional dependencies are needed. **Partial** records a specific boundary. **Pending** identifies work still needed.

| Area | Status | Evidence or boundary |
| --- | --- | --- |
| Landing and workspace | Tested | Responsive screenshots, mobile navigation, theme toggle, prompt upload, command palette, preview and refresh |
| Dashboard | Tested | Star a conversion, reopen the preset from Favorites and use the searchable catalog |
| PDF Studio | Tested | Move, duplicate, rotate, remove and undo or redo. The test reopens the downloaded PDF to check content and page orientation. |
| Image Studio | Tested | Resize, change quality, compare and export. The test decodes the WebP and checks dimensions before opening the result in the workspace. |
| Split view and page tools | Implemented | Adjustable divider, collapse, zoom, thumbnails, drag ordering and keyboard controls. Backend ordering is tested. |
| Email registration and sessions | Tested | Registration, login, logout, owner isolation, guest conversion and deletion |
| Google OAuth and password reset | Conditional | Authlib and SMTP STARTTLS flows included. Live redirect and mail delivery need credentials. |
| Saved workflows and favourites | Tested | Saved settings, replay, theme persistence and password exclusion |
| PDF editing | Tested | Split, merge, rotate, watermark, numbering, deletion, extraction, reorder, compression, protect and unlock |
| PDF export | Tested | Editable DOCX text, page images in PPTX, PNG, embedded image recovery and XLSX table extraction |
| Layout reconstruction | Partial | No exact PDF-to-Word layout recovery. DOCX previews are text sections. Legacy files and archives use download-first previews. |
| Native Office files | Conditional | LibreOffice exercised on DOCX, RTF and PPTX. Legacy DOC, PPT and every spreadsheet layout need broader fixtures. |
| HTML and Markdown | Partial | Text-focused conversion with basic heading and list handling. No browser rendering or remote resources. |
| Images | Tested | Resize, crop, WebP ZIP, JPEG, BMP, TIFF, GIF, ICO, PNG, simple SVG and multiple images to PDF |
| Additional codecs and edits | Implemented | HEIC and AVIF depend on codecs. Grayscale, metadata removal and rotation included. Animation and multi-frame preservation are pending. |
| Background removal | Conditional | Install rembg and its model. This path was not exercised. |
| Spreadsheet tools | Tested | CSV, JSON, XLSX, missing-cell counts and editable Excel bar chart from two columns |
| OCR | Tested | Printed English PNG to text and searchable PDF. Scan quality, handwriting and language packs affect output. OCR edits can be exported. |
| Local retrieval | Tested | FAISS, keyword coverage, source navigation, multi-file scope, stored passages and abstention on an unrelated query |
| Neural embeddings | Conditional | Sentence Transformers adapter requires model installation. No neural-quality benchmark. |
| Provider integration | Conditional | Gemini and Ollama transport contracts tested with controlled responses. No live cloud key or local LLM inference was used. |
| Summaries | Tested | Local representative sentences and Word export. Multi-group provider logic is tested with a controlled client. |
| Study generation | Tested | A real lecture produces 12 editable slides, notes and 15 source-based multiple-choice blanks offline. |
| Generative writing and translation | Conditional | Model prompts support explanations, structured study material, chapter or custom summaries, translations and slide content. Quality and multilingual output require live evaluation. |
| Natural-language agent | Tested | Rule selection, parameters, refusal of invalid plans, provider response validation, separate outputs and ZIP workflow |
| General workflow composition | Partial | The planner uses one shared selection. Independent steps and selected combinations are supported. There is no arbitrary dependency graph, separate file subset per step or automatic clarification dialogue. |
| Document comparison | Tested | Side-by-side changed blocks, additions, removals, changed numbers and DOCX report. Semantic explanation needs a provider. |
| Suggestions | Partial | Rules use extensions and filename cues. There is no trained resume or research-paper classifier. |
| Background jobs | Tested | Local executor, API state, cancellation of a queued task, refresh and a live PostgreSQL / Redis / RQ check |
| Batches | Tested | Two jobs, per-job status, successful and failed counts, retries, cancellation and ZIP creation. The history view groups related tasks by selected files. |
| Cube | Tested | Real Three.js rendering, moves, undo, scramble and reverse-history solve. Drag and touch logic is implemented. Physical touch hardware and a manual solve were not tested. |
| Retention | Tested | Expired access, cleanup, indexing cascade, deletion and authorization |
| Storage | Conditional | Local tested. S3 adapter present, live bucket behavior unverified. |
| Deployment | Partial | Python and npm clean installs tested in Linux. Compose YAML and CI supplied. No running Docker daemon, hosted deployment or native Windows test. |
| Production hardening | Pending | Isolated converter sandbox, malware scanning, shared quotas, tracing, durable dispatch reconciliation, load testing and independent review |
| Optional second game | Pending | The twisty cube is the only game. |

