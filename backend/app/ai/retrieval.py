import re
import unicodedata
from functools import lru_cache

from sqlalchemy import select

from ..converters.extract import pages
from ..db import File, Passage, Session
from ..storage import Problem


def chunks(text, size=1000):
    """Split near section boundaries with overlap, staying inside each page."""
    text = unicodedata.normalize("NFKC", text).strip()
    while len(text) > size:
        pos = max(text.rfind(sep, size // 2, size) for sep in ("\n", ". ", "? ", "! "))
        end = pos + 1 if pos >= 0 else size
        yield text[:end].strip()
        overlap = text[max(0, end - 160) : end]
        boundary = max(
            overlap.rfind(sep, 0, len(overlap) - 1) for sep in ("\n", ". ", "? ", "! ")
        )
        start = end - len(overlap) + boundary + 1 if boundary >= 0 else end - 100
        text = text[start:].strip()
    if text:
        yield text


@lru_cache
def encoder(name):
    if name == "local":
        from sklearn.feature_extraction.text import HashingVectorizer

        return HashingVectorizer(
            n_features=1536,
            stop_words="english",
            alternate_sign=False,
            ngram_range=(1, 2),
        )
    try:
        from sentence_transformers import SentenceTransformer

        return SentenceTransformer(name, trust_remote_code=False, device="cpu")
    except Exception:
        raise Problem(
            "Embedding model unavailable. Install sentence-transformers and download the configured model or set EMBEDDING_MODEL=local."
        )


def encode(texts, model):
    import numpy as np

    if model == "local":
        return encoder(model).transform(texts).toarray().astype("float32")
    return np.asarray(
        encoder(model).encode(texts, normalize_embeddings=True), dtype="float32"
    )


def index(item, path, progress, model):
    with Session() as db:
        existing = db.scalars(
            select(Passage)
            .where(Passage.file == item.id, Passage.model == model)
            .order_by(Passage.id)
        ).all()
        if existing:
            progress(f"Reused {len(existing)} indexed passages")
            return existing
    sections = pages(path)
    progress(f"Read {len(sections)} pages or sections")
    passages = [
        Passage(
            file=item.id,
            body=piece,
            page=i,
            heading=text.split("\n", 1)[0][:100],
            model=model,
        )
        for i, text in enumerate(sections, 1)
        for piece in chunks(text)
    ]
    if not passages:
        raise Problem("No readable text found. Try a clearer scan.")
    vectors = encode([p.body for p in passages], model)
    for p, v in zip(passages, vectors):
        p.vector = v.tobytes()
    with Session() as db:
        current = db.scalar(
            select(File)
            .where(File.id == item.id, File.owner == item.owner)
            .with_for_update()
        )
        if not current:
            raise Problem("Source removed.")
        other = db.scalars(
            select(Passage)
            .where(Passage.file == item.id, Passage.model == model)
            .order_by(Passage.id)
        ).all()
        if other:
            return other
        db.add_all(passages)
        db.commit()
    progress(f"Indexed {len(passages)} passages")
    return passages


def keywords(text):
    from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS

    return (
        set(re.findall(r"\w{2,}", text.casefold()))
        - ENGLISH_STOP_WORDS
        - {
            "document",
            "file",
            "explain",
            "tell",
            "does",
            "say",
            "pdf",
            "according",
            "describe",
            "chapter",
            "simple",
            "language",
            "please",
            "mentions",
            "did",
        }
    )


def retrieve(passages, query, model, limit=6):
    """FAISS exact cosine ranking over the selected files, blended with term coverage."""
    import faiss
    import numpy as np
    from sklearn.decomposition import TruncatedSVD
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.preprocessing import normalize

    matrix = np.stack([np.frombuffer(p.vector, dtype=np.float32) for p in passages])
    vector = encode([query], model)
    idx = faiss.IndexFlatIP(matrix.shape[1])
    idx.add(matrix)
    similarities, order = idx.search(vector, len(passages))
    terms = keywords(query)
    latent = np.zeros(len(passages))
    if model == "local" and len(passages) > 3:
        try:
            tf = TfidfVectorizer(stop_words="english", max_features=20000)
            docs = tf.fit_transform(p.body for p in passages)
            svd = TruncatedSVD(
                n_components=min(64, len(passages) // 2, docs.shape[1] - 1),
                random_state=17,
            )
            features = normalize(svd.fit_transform(docs))
            latent = (
                features @ normalize(svd.transform(tf.transform([query]))).T
            ).ravel()
        except ValueError:
            pass
    scores = []
    for i, sim in zip(order[0], similarities[0]):
        common = terms & keywords(passages[i].body)
        coverage = len(common) / max(1, len(terms))
        if (not common or coverage < 0.24) and (model == "local" or sim < 0.40):
            continue
        scores.append((0.5 * sim + 0.4 * coverage + 0.1 * latent[i], int(i)))
    return [passages[i] for _, i in sorted(scores, reverse=True)[:limit]]


def cite(p, names, query=""):
    candidates = sentences(p.body)
    words = keywords(query)
    quote = (
        max(candidates, key=lambda s: len(words & keywords(s)), default=p.body)
        if query
        else p.body
    )

    return dict(
        file=p.file,
        name=names[p.file],
        page=p.page,
        heading=p.heading,
        quote=quote[:240],
    )


def sentences(body):
    return [
        s.strip()
        for s in re.split(
            r"(?<=[.?!])\s+|\n+", re.sub(r"(?<=[a-z,])\n(?=[a-z])", " ", body)
        )
        if len(s.strip()) > 5
    ]


def extractive(passages, query="", count=6):
    from collections import Counter

    candidates = [
        (sentence, n)
        for n, p in enumerate(passages, 1)
        for sentence in sentences(p.body)
    ]
    freq = Counter(t for sentence, _ in candidates for t in keywords(sentence))
    q = keywords(query)

    def score(pair):
        terms = keywords(pair[0])
        return (
            sum(freq[t] for t in terms) / max(1, len(terms)) ** 0.65
            + len(q & terms) * max(freq.values(), default=1) * 10
        )

    if not candidates:
        return passages[0].body[:500] + " [1]"
    if q:
        chosen = sorted(candidates, key=score, reverse=True)[:count]
        best = len(q & keywords(chosen[0][0]))
        chosen = [
            p for p in chosen if len(q & keywords(p[0])) >= max(1, best)
        ] or chosen[:1]
    else:
        # Pick one representative sentence per region to cover the full source.
        import numpy as np

        chosen = [
            max([candidates[i] for i in block], key=score)
            for block in np.array_split(
                range(len(candidates)), min(count, len(candidates))
            )
        ]
    return "\n\n".join(f"{s[:600]} [{i}]" for s, i in chosen)
