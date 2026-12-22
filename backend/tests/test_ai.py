import httpx
import pytest
from app.ai.answers import respond
from app.ai.planner import plan, rules
from app.ai.provider import Provider
from app.ai.retrieval import chunks
from app.db import Passage
from app.schema import Request
from app.storage import Problem


def command(prompt, **values):
    return Request(files=["test"], prompt=prompt, **values)


@pytest.mark.parametrize(
    "phrase,expected",
    [
        ("Remove pages 2, 5 and 8 from this PDF.", ["delete_pages"]),
        ("Convert this PDF into a Word document.", ["convert"]),
        (
            "Make a 12-slide presentation, generate short notes and create 15 MCQs.",
            ["slides", "notes", "quiz"],
        ),
        ("Convert Word files to PDF and merge.", ["merge"]),
        ("Extract all the tables into an Excel spreadsheet.", ["tables"]),
        ("Create study notes and flashcards from this PDF.", ["notes", "flashcards"]),
        ("Convert this file", []),
        ("Translate this document into Hindi.", ["translate"]),
        ("Explain chapter three in simple language.", ["chat"]),
    ],
)
def test_planner(phrase, expected):
    assert [s.tool for s in rules(command(phrase))] == expected


def test_parameters():
    assert rules(command("Remove pages 2, 5 and 8"))[0].pages == "2,5,8"
    steps = rules(
        command(
            "Make a 12-slide presentation, generate short notes and create 15 MCQs."
        )
    )
    assert steps[0].count == 12 and steps[-1].count == 15


def test_gemini_request_contract(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "offline-test")

    def transport(endpoint, headers, json, timeout):
        assert endpoint.endswith("/interactions") and json["store"] is False
        assert headers["x-goog-api-key"] == "offline-test"
        assert json["response_format"]["schema"]["type"] == "object"
        assert "secret passage" not in json["input"]
        return httpx.Response(
            200,
            request=httpx.Request("POST", endpoint),
            json={
                "steps": [
                    {"type": "thought"},
                    {
                        "type": "model_output",
                        "content": [
                            {
                                "type": "text",
                                "text": '{"steps":[{"tool":"convert","target":"docx"}]}',
                            }
                        ],
                    },
                ]
            },
        )

    monkeypatch.setattr(httpx, "post", transport)
    steps = plan(
        command("I need a Word version", ai=True, text="secret passage"),
        ["pdf"],
        Provider(),
        lambda _: None,
    )
    assert steps[0].target == "docx"


def test_unknown_tool_rejected(monkeypatch):
    provider = Provider()
    provider.kind = "Gemini"
    monkeypatch.setattr(provider, "ask", lambda *args: {"steps": [{"tool": "unknown"}]})
    with pytest.raises(Problem):
        plan(command("What time is lunch?", ai=True), ["pdf"], provider, lambda _: None)


def test_rate_limit_keeps_local_commands(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "offline-test")
    monkeypatch.setattr(httpx, "post", lambda *a, **kw: httpx.Response(429))
    steps = plan(
        command("Convert to PNG", ai=True), ["jpg"], Provider(), lambda _: None
    )
    assert steps[0].target == "png"
    with pytest.raises(Problem, match="quota"):
        plan(command("Generate quiz", ai=True), ["txt"], Provider(), lambda _: None)


def test_ollama_contract(monkeypatch):
    monkeypatch.setenv("OLLAMA_URL", "http://localhost:11434")

    def transport(endpoint, headers, json, timeout):
        assert endpoint.endswith("/api/chat") and json["stream"] is False
        return httpx.Response(
            200,
            request=httpx.Request("POST", endpoint),
            json={"message": {"content": "ok"}},
        )

    monkeypatch.setattr(httpx, "post", transport)
    assert Provider().ask("system", "evidence") == "ok"


def test_whole_document_map_reduce(monkeypatch, tmp_path):
    passages = [
        Passage(
            file="a",
            body="part" + str(i) + " " + "word " * 195,
            heading="Title",
            page=i + 1,
        )
        for i in range(52)
    ]
    provider = Provider()
    called = []

    def generate(instruction, data):
        called.append(" ".join(data["evidence"]))
        return "Digest [1]"

    monkeypatch.setattr(provider, "ask", generate)
    req = command("Summarize it", tool="summary", ai=True)
    out, _ = respond(
        req.options(),
        req,
        passages,
        "local",
        {"a": "file.pdf"},
        provider,
        [],
        lambda _: None,
        tmp_path,
    )
    assert len(called) >= 4 and "part0 " in called[0] and "part51 " in called[-2]
    assert "Digest" in called[-1] and len(out["refs"]) == 52


def test_overlap():
    parts = list(chunks("Z" * 2100))
    assert len(parts) == 3 and len(parts[-1]) == 300
