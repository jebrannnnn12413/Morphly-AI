# System architecture

Morphly is a modular monolith. The API, local supervisor and RQ worker import the same Python package. A task process gets a job ID and loads the validated request from the shared database. It cannot accept a model-supplied executable or a filesystem path.

## Request path

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as FastAPI
    participant D as SQL and files
    participant Q as Queue
    participant W as Worker
    B->>A: Start session and upload
    A->>D: Validate bytes and persist owner
    A-->>B: File ID
    B->>A: Selected IDs and task
    A->>D: Authorize and insert queued job
    A->>Q: Dispatch ID
    A-->>B: 202 and job ID
    Q->>W: Claim once
    W->>D: Load fresh input copies
    loop Meaningful milestones
        W->>D: Record step
        A-->>B: SSE status change
        B->>A: Refresh task and file lists
    end
    W->>D: Publish outputs and finish
    B->>A: Download by file ID
    A->>D: Check owner and expiry again
    A-->>B: Stream attachment
```

SSE carries IDs, states and modification times. TanStack Query reloads the detailed records. Periodic polling covers missed events. A completed request stays visible after refresh while the job is retained. The cube runs a separate animation loop inside the browser and never controls task speed.

### Queue and process boundary

- In development, a bounded thread pool supervises child processes. The API stays responsive during most conversions. File validation and preview work still use the API's thread pool.
- With Redis configured the API places ordinary job IDs on the `morphly` queue. RQ invokes `perform`. One conditional SQL update changes queued to processing. Only the successful claimant continues.
- Password tools stay on a local supervisor even in Redis mode. A PDF password is passed to the child through stdin. It is excluded from the persisted request. A retry asks for it again.
- A task directory contains input copies and one output directory per step. A final transaction checks the job state, registers output metadata and sets the completed state. Storage writes are outside the SQL transaction. Ordinary exceptions trigger compensating deletion. An abrupt process kill can still leave an orphaned blob.
- Cancellation updates the job record. The supervisor polls, terminates the task process group on Unix and cleans up. Windows terminates the direct child. Interrupted jobs become failed after a stale interval. Explicit retry creates another job, which avoids silently repeating paid model calls.

```mermaid
stateDiagram-v2
    [*] --> queued
    queued --> processing
    queued --> cancelled
    queued --> failed
    processing --> completed
    processing --> failed
    processing --> cancelled
    completed --> expired
    failed --> expired
    cancelled --> expired
    expired --> [*]
```

Expiry also applies to active jobs that outlive their inputs. Normal job queries hide expired jobs. The janitor wipes their payloads and retains an internal tombstone for up to an additional hour.

## Data model

```mermaid
erDiagram
    ACCOUNTS ||--o{ SESSIONS : owns
    ACCOUNTS ||--o{ FILES : owns
    ACCOUNTS ||--o{ JOBS : submits
    FILES ||--o{ PASSAGES : contains
    ACCOUNTS {
        string id PK
        string email UK
        string password
        json prefs
    }
    SESSIONS {
        string token PK
        string owner FK
        float expires
    }
    FILES {
        string id PK
        string owner FK
        string digest
        string source
        float expires
    }
    PASSAGES {
        int id PK
        string file FK
        int page
        string heading
        string model
        binary vector
    }
    JOBS {
        string id PK
        string owner FK
        string state
        json request
        json steps
        json result
    }
```

Every session belongs to an account. Guests have a null email. Registering upgrades that account and rotates the session. Signing into an existing account opens a separate namespace. The file source stores an optional job ID as provenance. Input IDs live in the validated request JSON. There is no cascading job-to-output foreign key, since deleting one source can leave independent copies. Account deletion cascades through SQL rows after stored files are removed. SHA-256 identifies duplicate uploads within one owner.

## Retrieval and generation

```mermaid
flowchart TD
  S["Authorized file selection"] --> E["Extract sections and OCR"]
  E --> C["Chunk within each section"]
  C --> V["Persist text and vectors"]
  V --> T{"Request type"}
  T -->|Question| F["FAISS and keyword ranking"]
  T -->|Whole document| M["Group every passage"]
  F --> R{"Provider enabled?"}
  M --> R
  R -->|Yes| G["Generate from evidence"]
  R -->|No| X["Select source sentences"]
  X --> A["Answer and references"]
  G --> A
  A --> P["Navigate to source"]
```

Page numbers are one-based PDF pages or slides. Excel uses worksheet positions. Word, Markdown, HTML and plain text use logical sections, generally up to 3,000 characters. Chunks aim for 1,000 characters and reuse a boundary near the previous end. A passage keeps a heading, section number, file ID, text, embedding model ID and float32 vector.

The default encoder hashes words and bigrams into normalized vectors of size 1,536. Larger selections also get a TF-IDF and truncated SVD signal. With a named Sentence Transformers model, the encoder returns neural vectors instead. FAISS IndexFlatIP performs an exact inner product scan on selected vectors. Normalized vectors turn this score into cosine similarity. Keyword coverage and optional latent similarity contribute to the final score. The selected passage matrix is built per query. SQL persists vectors between jobs. Cost grows linearly with selected passages and vector dimensions.

The system returns a clear no-match response when retrieval finds no relevant passages. Lexical matching can miss synonyms and can also match a related passage without the requested fact. A model answer can still misinterpret evidence. Citation numbers are range-checked, which cannot establish that each claim follows from its cited text.

For long generative summaries, groups of roughly 18,000 characters produce partial digests. A final call combines them. Local summaries choose high-scoring sentences from regions spanning the input. Neither path relies on top-six retrieval for whole-document coverage. Translation processes successive groups. A per-job provider budget caps work and fails explicitly if exceeded.

## Agent boundary

A manual tool selection takes precedence. Automatic requests use rules or structured model output. The schema permits known actions and bounded arguments. The planner receives the prompt and extensions. It has no document text, account operations, raw paths or arbitrary shell access. A second phase receives evidence and can return text or slide data only. Only the application can dispatch a converter.

One command may request several independent outputs. A summary can target DOCX, image transforms can be zipped, and Office-to-PDF can feed the merge function. The system does not interpret arbitrary multi-step programs. Up to five model-planned steps share the same original selection. An ambiguous plan produces a clarification error.

## Operational limits

The single schema revision bootstraps the current tables. Freeze that baseline before the first schema change and add reviewed Alembic revisions. For higher traffic, move rate accounting into Redis, add a transactional dispatch outbox, run native parsers in an isolated service with restricted network and credentials, add orphan reconciliation, cache neural models in supervised workers and evaluate partitioned persistent vector search.

