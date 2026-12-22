import json
import shutil

import pymupdf as fitz
import pytest
from app.ai.answers import compare
from app.converters.data import analyze
from app.converters.extract import full_text
from app.converters.inspectors import pdf, validate
from app.converters.registry import convert
from app.converters.slides import deck
from app.schema import Options
from app.storage import Problem
from openpyxl import load_workbook
from PIL import Image
from pptx import Presentation


def run(path, folder, tool="convert", password="", **kwargs):
    return convert([path], folder, Options(tool=tool, **kwargs), password)[0]


def test_pdf_merge_split(tmp_path, samples):
    path = samples / "Solar-pilot.pdf"
    parts = convert([path], tmp_path, Options(tool="split"))
    assert len(parts) == 3
    out = convert(parts, tmp_path, Options(tool="merge"))[0]
    with pdf(out) as doc:
        assert len(doc) == 3 and "June" in doc[1].get_text()


@pytest.mark.parametrize(
    "tool,spec,count,keyword",
    [
        ("delete_pages", "1,2", 1, "September"),
        ("extract_pages", "2", 1, "June"),
        ("reorder", "3,2,1", 3, "Next steps"),
        ("compress", "", 3, "Campus"),
        ("number", "", 3, "Campus"),
        ("watermark", "", 3, "Review"),
    ],
)
def test_pdf_operations(tmp_path, samples, tool, spec, count, keyword):
    out = run(samples / "Solar-pilot.pdf", tmp_path, tool, pages=spec, label="Review")
    with pdf(out) as doc:
        assert len(doc) == count and keyword in doc[0].get_text()


def test_password(tmp_path, samples):
    path = samples / "Solar-pilot.pdf"
    locked = run(path, tmp_path, "protect", password="test-password")
    with pytest.raises(Problem):
        pdf(locked, "incorrect")
    unlocked = run(locked, tmp_path, "unlock", password="test-password")
    with pdf(unlocked) as doc:
        assert len(doc) == 3 and not doc.needs_pass


def test_convert_pptx(tmp_path, samples):
    deck = Presentation(
        run(samples / "Solar-pilot.pdf", tmp_path, target="pptx", dpi=80)
    )
    assert len(deck.slides) == 3 and deck.slides[0].shapes[0].has_text_frame is False


def test_editable_deck(tmp_path):
    path = tmp_path / "deck.pptx"
    deck(
        [
            dict(
                title=f"Topic {i}",
                points=["One idea", "Second idea"],
                notes="Speaker notes",
            )
            for i in range(12)
        ],
        path,
        Options(count=12),
    )
    prs = Presentation(path)
    assert len(prs.slides) == 12 and "Topic 5" in prs.slides[5].shapes[1].text
    assert "Speaker notes" in prs.slides[3].notes_slide.notes_text_frame.text


def test_image_tools(tmp_path, samples):
    src = samples / "Meter-scan.png"
    for ext in ["jpg", "webp", "bmp", "tiff", "png", "gif", "ico"]:
        im = Image.open(run(src, tmp_path, "resize", width=200, target=ext))
        assert im.width == 200 or ext == "ico"
    assert Image.open(run(src, tmp_path, "crop", width=50, height=75)).size == (50, 75)
    dst = convert([src, src], tmp_path, Options(tool="merge"))[0]
    with pdf(dst) as doc:
        assert len(doc) == 2
    assert len(convert([dst], tmp_path, Options(tool="images"))) == 2


def test_ocr(tmp_path, samples):
    if not shutil.which("tesseract"):
        pytest.skip("Tesseract unavailable")
    path = samples / "Meter-scan.png"
    assert "June" in full_text(path)
    with pdf(run(path, tmp_path, "searchable")) as doc:
        assert "June" in doc[0].get_text()


def test_text_formats(tmp_path):
    for ext, body in [
        ("html", "<h1>Hello</h1><script>hidden</script>"),
        ("md", "# Hello"),
        ("txt", "Hello"),
    ]:
        path = tmp_path / ("test." + ext)
        path.write_text(body)
        validate(path)
        text = full_text(run(path, tmp_path, target="pdf"))
        assert "Hello" in text and "hidden" not in text
        assert "Hello" in full_text(run(path, tmp_path, target="docx"))


def test_data(tmp_path, samples):
    path = samples / "Energy.csv"
    excel = run(path, tmp_path, target="xlsx")
    validate(excel)
    assert load_workbook(excel).active["B3"].value == "2140"
    assert "Reviewer — 1 missing" in analyze(path)
    assert load_workbook(run(path, tmp_path, tool="chart")).active._charts
    assert "June" in run(excel, tmp_path, target="csv").read_text()
    data = run(path, tmp_path, target="json")
    assert json.loads(data.read_text())[0]["Month"] == "May"
    assert "July" in run(data, tmp_path, target="csv").read_text()


def test_compare(samples):
    a, b = [full_text(samples / f"Equipment-v{i}.docx") for i in (1, 2)]
    result, report = compare(a, b, None, False)
    assert (
        len(result["changes"]) == 2
        and "14 days" in report
        and result["changes"][0]["numbers"]
    )


def test_office(tmp_path, samples):
    if not shutil.which("soffice"):
        pytest.skip("LibreOffice unavailable")
    file = samples / "Equipment-v1.docx"
    validate(file)
    assert "Loan period" in full_text(run(file, tmp_path, target="pdf"))


def test_svg(tmp_path):
    src = tmp_path / "test.svg"
    src.write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="32" height="32" fill="blue"/></svg>'
    )
    validate(src)
    assert Image.open(run(src, tmp_path, target="png")).getpixel((10, 10))[2] == 255


def test_table_extraction(tmp_path):
    path = tmp_path / "table.pdf"
    with fitz.open() as doc:
        page = doc.new_page()
        for x in [40, 180, 320]:
            page.draw_line((x, 40), (x, 160))
        for y in [40, 80, 120, 160]:
            page.draw_line((40, y), (320, y))
        for row, values in enumerate(
            [["Month", "kWh"], ["May", "1960"], ["June", "2140"]]
        ):
            for col, text in enumerate(values):
                page.insert_text((50 + col * 140, 65 + row * 40), text)
        doc.save(path)
    table = load_workbook(run(path, tmp_path, "tables")).active
    assert table["A3"].value == "June" and table["B3"].value == "2140"


def test_rotate_and_render(tmp_path, samples):
    source = samples / "Solar-pilot.pdf"
    with pdf(run(source, tmp_path, "rotate", pages="2", angle=90)) as doc:
        assert doc[1].rotation == 90 and doc[0].rotation == 0
    png = run(source, tmp_path, target="png", pages="2", dpi=72)
    assert Image.open(png).size == (550, 720)


def test_legacy_rtf(tmp_path):
    if not shutil.which("soffice"):
        pytest.skip("LibreOffice unavailable")
    path = tmp_path / "letter.rtf"
    path.write_bytes(rb"{\rtf1\ansi Library hours}")
    validate(path)
    assert "Library hours" in full_text(run(path, tmp_path, target="docx"))
