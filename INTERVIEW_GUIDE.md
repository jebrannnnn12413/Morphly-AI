# Morphly AI · Interview preparation

## A 45-second introduction

“I built Morphly to solve a problem I run into while studying. A lecture can arrive as a scan, a slide deck or a PDF. I wanted one place to search it, verify the source and create study material. My frontend uses Next.js and TypeScript. FastAPI validates each request and queues a worker that handles the file. For questions, I split the text into passages and use FAISS and keywords to find evidence. Users can jump from a citation to its source. Search and conversion work locally. With a configured language model, the same system can generate answers and plan multi-step tasks. The most important design choice was keeping the authority to read files and run tools inside the backend.”

Use your own words. Run the app, change one feature and read its tests before presenting this as your work. If asked about AI assistance, describe the parts you verified and the decisions you can defend.

## A three-minute demonstration

1. **Show the problem.** Upload `Solar-pilot.pdf` as a guest. Ask “How much electricity was generated in June?” Click [1] and show the matching sentence on page two. Explain how a page reference travels from the parser to the UI.
2. **Show a failure.** Ask “Who invented aeroplanes?” Explain why returning a no-match message is useful. Avoid claiming every unsupported question is caught.
3. **Show tool execution.** Choose New task. Upload `Algorithms-lecture.txt` and request “Make a 12-slide presentation, generate short notes and create 15 MCQs.” Expand the steps and open the results. In local mode, the quiz uses blanks and choices drawn from the source.
4. **Show engineering.** Open Recent Activity and reload. Explain why a job survives a browser refresh. Click Play cube and make a turn. The backend handles tasks independently.
5. **Close with limits.** Explain the difference between editable generated slides and PDF pages embedded as images. Mention which provider you actually used.

## Product and architecture

### 1. Why did you build this project?

I wanted a faster way to study from different file formats and verify where answers came from. It also let me combine web development, databases, asynchronous processing and information retrieval in one product.

### 2. What problem does it solve?

It reduces the number of separate tools needed for extraction, conversion, comparison and study preparation. Keeping the source nearby makes checking a result easier.

### 3. Why FastAPI?

Its typed request models validate inputs and generate an API schema. Python also has strong document-processing libraries. Heavy conversion work runs outside the request.

### 4. Why Next.js if the backend is Python?

Next.js builds the React user interface and splits client code into chunks. A static export lets FastAPI serve everything at one origin. The tradeoff is a rebuild whenever I change the UI.

### 5. Why PostgreSQL?

Multiple workers need a shared transactional database. PostgreSQL supports concurrent transactions, row locks, foreign keys and JSON. The simpler local profile uses SQLite so a reviewer can start quickly.

### 6. What does modular monolith mean here?

The API, worker and converters use one codebase and database. Modules have separate responsibilities. The worker can run separately without requiring another product-specific API or duplicated business logic.

### 7. What happens after I drag in a file?

The browser sends multipart data. The API checks the session, size and format, calculates a digest, writes the bytes under a generated name and returns file metadata.

### 8. Why keep bytes outside SQL?

The database handles ownership, relationships, expiry and job state. A filesystem or object store handles larger binary objects. This creates a consistency problem if one write succeeds and the other fails, so the code attempts cleanup.

### 9. What does a job record contain?

An ID, owner, state, requested operation, file IDs, timestamps, progress steps, error information and result metadata. PDF passwords are excluded from the persisted request.

### 10. How would you add another format?

Implement a converter, validate the input, register compatible targets and add tests that reopen real outputs. Update the UI and documentation only after the conversion works.

## AI and retrieval

### 11. What is RAG?

Retrieval-augmented generation means finding relevant information before asking a model to answer. Here the evidence comes from selected files and carries page or section numbers.

### 12. What is an embedding?

An embedding is a numerical representation of text. A neural embedding model can place passages with related meanings near one another. The default lightweight mode uses hashed word features, which depend more on matching vocabulary.

### 13. Why split documents into chunks?

A large document contains many topics. Smaller passages improve retrieval precision and make it easier to cite a specific source. Chunks that are too small can lose context.

### 14. How do you preserve context at boundaries?

The splitter looks for nearby sentence or line boundaries and reuses part of the preceding text. It keeps each chunk on its own source page or logical section.

### 15. How does vector search work?

The query and passages use the same encoder. FAISS compares the query vector with selected passage vectors. More similar passages rank higher. This implementation scans all selected vectors exactly.

### 16. What is cosine similarity?

It measures the angle between two vectors. With unit-length vectors, cosine similarity equals the dot product. For example, two identical normalized vectors have a dot product of one.

### 17. Why combine semantic and keyword search?

Exact terms such as course codes or names can be important. Neural embeddings can catch paraphrases. The ranker blends similarity with the fraction of query terms present in a passage.

### 18. What does the default local model actually do?

It hashes words and pairs of words into 1,536 numeric features. For more than three passages, a reduced TF-IDF representation adds a corpus-derived signal. This is useful for keyword-rich questions but weaker on paraphrases. A configured Sentence Transformers encoder provides neural retrieval.

### 19. How do you avoid mixing different users' data?

The API checks each input against the current owner and expiry. The worker checks again. It constructs a temporary FAISS index using only passages from that authorized selection.

### 20. Why can a citation open a page?

Each passage stores the original file ID and a one-based page or section number. The API returns a short source quote. Clicking a reference tells the preview to open the page and search for that text.

### 21. How do you reduce hallucinations?

I retrieve evidence, ask the generator to stay within it, show references and return a clear no-match result when retrieval fails. The model can still misread evidence. Users can inspect the original.

### 22. How do you summarize a long document?

The hosted path groups all passages, summarizes the groups and combines those digests. The local path selects representative sentences across regions of the source. A search over only the top matches could miss whole chapters.

### 23. How does the agent decide what to do?

Local rules recognize common commands. With provider opt-in, a model can return a structured list of tools and parameters. The backend validates each step and executes an allowed function.

### 24. Is it safe to trust structured JSON automatically?

No. JSON provides structure. The application still checks allowed tools, value ranges, file ownership and compatibility. Invalid requests fail or fall back to a supported local operation.

### 25. How do you handle instructions hidden inside a PDF?

The planner receives only the user's command and extensions. Evidence is passed separately to an answer generator without action permissions. A document can still affect wording, so automatic side effects remain outside generation.

### 26. How do you handle follow-up questions?

The worker reads recent completed answers for the same account and exact file set. It sends a limited history when generation is enabled. Local mode uses a narrower follow-up heuristic.

### 27. What happens if a model key is missing or quota runs out?

Users can convert, search, summarize and create source-based exercises in local mode. A rejected AI call reports the problem. Known file commands can fall back to local execution. Translation needs a configured provider.

### 28. How would you measure retrieval quality?

I would label the correct source pages for many questions, then measure top-one accuracy, recall at five and no-answer performance. The included six-question check on one synthetic PDF is a smoke test. It cannot establish general accuracy.

### 29. Why not send an entire document for every question?

It increases exposure, latency and input cost. A question often needs only a few passages. Whole-document transformations are different because they must cover all sections.

### 30. Why might OCR produce a wrong answer?

Blur, skew, handwriting or the wrong language pack can corrupt extracted text before retrieval. The UI lets users review and export corrected text. I would add word confidence and bounding boxes next.

## Jobs, reliability and security

### 31. Why use Redis and workers?

A queue absorbs bursts and lets the API acknowledge work quickly. Workers process queued tasks independently. SQL remains the place to check the user-visible state.

### 32. What is the difference between concurrency and parallelism?

Concurrency means making progress on several tasks during the same period. Parallelism means executing work at the same instant. Separate processes allow CPU-heavy conversions to run on multiple cores.

### 33. How do you prevent duplicate processing?

A worker conditionally updates a queued job to processing. Only the process that changes that row starts the conversion. Separate submissions still create separate jobs.

### 34. What happens when a worker crashes?

The supervisor marks an abnormal child exit as failed. If the supervisor itself disappears, stale job cleanup marks the task interrupted. The user can retry. I would add leases, heartbeats and reconciliation for production.

### 35. How is progress reported?

The worker records real milestones. The API streams state changes using server-sent events. The frontend refreshes the job record and shows steps. A spinner represents unknown durations.

### 36. How does cancellation work?

The API updates the state to cancelled. The supervisor checks the database and stops the child process. A publish check blocks normal completion after cancellation. Already transmitted model requests cannot be recalled.

### 37. How do you process large files?

Uploads are copied in bounded blocks. The application limits input size, page count, decoded pixels, archive expansion and job duration. Some libraries still load a whole image or sheet into memory, so running very large workloads would require more streaming and stronger resource controls.

### 38. How do you protect passwords and sessions?

Passwords use Argon2 hashing. A random cookie identifies a server-side session. The database stores a digest of that cookie. HTTPS deployments should enable the secure cookie flag. Logout revokes the session.

### 39. How are guest files cleaned up?

A guest upload gets an expiry time. Access checks reject expired files immediately. The cleanup process removes stored bytes and metadata on its next sweep. Passage rows are removed by the file foreign key.

### 40. What does deleting a file mean?

It removes that file and the related task records that use it as input. Separately created outputs can remain until deleted or expired. Backups and provider retention require independent policies.

### 41. How accurate is PDF conversion?

A PDF describes the appearance of a page. It may contain positioned glyphs or a scan with no paragraphs. This project creates editable Word text and preserves page breaks, but complex layouts can change.

### 42. Why might compression increase file size?

The original might already use efficient compression. Re-encoding, different metadata and container overhead can increase the size. The UI compares actual byte counts and reports the direction of change.

### 43. How does the cube know it is solved?

Each sticker has a color and a direction. After a legal turn the program checks that every outward face contains just one color. This works even if the whole cube is viewed from another angle.

### 44. Does the cube implement a general solver?

It replays the recorded moves in reverse order with opposite directions. That solves any state reached through the recorded path. It cannot solve an arbitrary imported state or guarantee the shortest solution.

### 45. How would you scale this project?

I would start with measured bottlenecks. Add workers for queue delay, move files into private object storage, enforce shared rate limits and use persistent partitioned vector indexes for large workspaces. Keep model inference separate when startup dominates latency.

### 46. What would you improve first?

I would isolate native parsing from application credentials, add a reconciliation job for orphaned files and build a multilingual retrieval evaluation set. Those improvements address the main remaining risks in a public deployment.

## What to show in the code

- Open `backend/app/ai/planner.py` and explain why the planner never reads a PDF.
- Open `backend/app/queue.py` and point to the conditional state update.
- Open `backend/app/ai/retrieval.py` and trace one query into the FAISS index.
- Open `backend/tests/test_api.py` and show the ownership, citation and three-output tests.
- Explain one limitation voluntarily. Showing the difference between extractive and generative modes is a good place to start.

