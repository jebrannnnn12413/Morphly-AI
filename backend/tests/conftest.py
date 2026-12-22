import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

test_dir = tempfile.TemporaryDirectory()
root = Path(test_dir.name)
os.environ.update(
    STORAGE_PATH=str(root),
    DATABASE_URL="sqlite:///" + str(root / "test.sqlite"),
    REDIS_URL="",
    SAMPLES_ONLY="0",
    SECURE_COOKIE="0",
    GEMINI_API_KEY="",
    OLLAMA_URL="",
    S3_BUCKET="",
    MAX_UPLOAD_SIZE="2",
    EMBEDDING_MODEL="local",
    SECRET_KEY="temporary-test-key",
)
from app.main import app, hits


@pytest.fixture
def samples():
    return Path(__file__).resolve().parents[2] / "sample_files"


@pytest.fixture
def client():
    hits.clear()
    with TestClient(app, headers={"X-Morphly": "web"}) as client:
        client.get("/api/me")
        yield client
