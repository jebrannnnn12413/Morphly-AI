import io
import os
import re
import shutil
import subprocess
import unicodedata

from docx import Document
from openpyxl import load_workbook
from pptx import Presentation

from ..config import env
from ..storage import Problem
from .inspectors import IMAGES, PlainHTML, pdf, read_image


def raster(page, dpi):
    if page.rect.width * page.rect.height * (dpi / 72) ** 2 > 32_000_000:
        raise Problem("Page too large. Reduce the DPI.")
    return page.get_pixmap(dpi=dpi, alpha=False)


def ocr(data, output="txt"):
    if not shutil.which("tesseract"):
        raise Problem("Install Tesseract and add it to PATH for OCR.")
    proc = subprocess.run(
        ["tesseract", "stdin", "stdout", "-l", env("OCR_LANG", "eng"), output],
        input=data,
        env={
            k: v
            for k, v in os.environ.items()
            if k
            in (
                "PATH",
                "LANG",
                "LC_ALL",
                "HOME",
                "TMPDIR",
                "TEMP",
                "TMP",
                "TESSDATA_PREFIX",
                "SystemRoot",
                "SYSTEMROOT",
                "WINDIR",
                "LD_LIBRARY_PATH",
                "OMP_NUM_THREADS",
            )
        },
        capture_output=True,
        timeout=45,
    )
    if proc.returncode:
        raise Problem("OCR failed. Check the installed Tesseract language data.")
    return proc.stdout if output == "pdf" else proc.stdout.decode("utf8").strip()


def sheets(path):
    workbook = load_workbook(path, read_only=True, data_only=True)
    try:
        for ws in workbook:
            if (ws.max_row or 1) * (ws.max_column or 1) > 300000:
                raise Problem("Use a sheet with under 300,000 cells.")
            yield (
                ws.title,
                [[v if v is not None else "" for v in row] for row in ws.values],
            )
    finally:
        workbook.close()


def raw_pages(path, enable_ocr=True):
    ext = path.suffix[1:]
    if ext == "pdf":
        with pdf(path) as doc:
            for page in doc:
                text = page.get_text(sort=True)
                if not text.strip() and enable_ocr:
                    text = ocr(raster(page, 190).tobytes("png"))
                yield text
    elif ext in IMAGES | {"svg"}:
        im = read_image(path)
        data = io.BytesIO()
        im.save(data, format="PNG")
        yield ocr(data.getvalue()) if enable_ocr else ""
    elif ext == "docx":
        doc = Document(path)
        text = "\n".join(p.text for p in doc.paragraphs)
        for t in doc.tables:
            text += "\n" + "\n".join(
                " | ".join(c.text for c in r.cells) for r in t.rows
            )
        yield from sections(text)
    elif ext == "pptx":
        for s in Presentation(path).slides:
            yield "\n".join(
                sh.text
                if sh.has_text_frame
                else "\n".join(
                    " | ".join(c.text for c in row.cells) for row in sh.table.rows
                )
                for sh in s.shapes
                if sh.has_text_frame or sh.has_table
            )
    elif ext == "xlsx":
        for title, rows in sheets(path):
            yield title + "\n" + "\n".join(" | ".join(map(str, row)) for row in rows)
    elif ext in ("doc", "ppt", "rtf", "zip"):
        raise Problem("Convert this file to a modern document format first.")
    else:
        text = path.read_text("utf-8-sig")
        if ext == "html":
            parser = PlainHTML()
            parser.feed(text)
            text = "".join(parser.lines)
        yield from sections(text)


def sections(text):
    for start in range(0, len(text), 3000):
        yield text[start : start + 3000]


def pages(path, enable_ocr=True):
    results = []
    total = 0
    for raw in raw_pages(path, enable_ocr):
        total += len(raw)
        if total > 2_000_000:
            raise Problem(
                "Text exceeds 2 million characters. Split this document first."
            )
        results.append(
            unicodedata.normalize(
                "NFKC", re.sub(r"[\x00-\x08\x0b-\x1f]", "", raw)
            ).strip()
        )
    return results or [""]


def full_text(path):
    text = "\n\n".join(pages(path)).strip()
    if not text:
        raise Problem(
            "No readable text found. Try a clearer scan or change the OCR language."
        )
    return text
