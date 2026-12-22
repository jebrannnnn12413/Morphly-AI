"""Measure small, reproducible examples. These are not concurrency benchmarks."""

import sys
import time
from pathlib import Path
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "backend"))
from app.ai.retrieval import encode, retrieve
from app.converters.extract import pages
from app.converters.registry import convert
from app.db import Passage
from app.schema import Options

samples = root / "sample_files"
with TemporaryDirectory() as tmp:
    for file, target in [
        ("Meter-scan.png", "webp"),
        ("Solar-pilot.pdf", "docx"),
        ("Energy.csv", "xlsx"),
    ]:
        p = samples / file
        start = time.perf_counter()
        out = convert([p], Path(tmp), Options(tool="convert", target=target))[0]
        ms = (time.perf_counter() - start) * 1000
        a, b = p.stat().st_size, out.stat().st_size
        print(
            f"{file} -> {target}: {ms:.1f} ms | {a} -> {b} bytes | {(b / a - 1) * 100:+.1f}%"
        )
    data = pages(samples / "Solar-pilot.pdf")
    passages = [
        Passage(body=s, page=i, vector=v.tobytes())
        for i, (s, v) in enumerate(zip(data, encode(data, "local")), 1)
    ]
    questions = [
        ("How many rooftop panels were installed?", 1),
        ("When was installation finished?", 1),
        ("How much electricity was generated in June?", 2),
        ("Who checks the meter?", 2),
        ("What is the review schedule?", 3),
        ("Has a funding decision been made?", 3),
    ]
    correct = 0
    for q, n in questions:
        found = retrieve(passages, q, "local")
        answer = found[0].page if found else None
        correct += int(n == answer)
        print(q, answer, "expected", n)
    print(f"First page hit: {correct}/{len(questions)} on one sample PDF")
