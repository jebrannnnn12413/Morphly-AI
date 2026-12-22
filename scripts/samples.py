from pathlib import Path

import pymupdf as fitz
from docx import Document

out = Path(__file__).resolve().parent.parent / "sample_files"
doc = fitz.open()
sections = [
    (
        "Campus solar pilot",
        "Project overview",
        "The pilot uses 48 rooftop solar panels to supply daytime electricity to the university library. Installation finished in April.",
        "48 panels",
        "The first phase covers only the library. The computer lab is a candidate for phase two.",
    ),
    (
        "Energy performance",
        "Meter readings",
        "In June the panels generated 2,140 kWh of electricity. This was 180 kWh more than the May reading.",
        "2,140 kWh",
        "Readings come from the rooftop inverter. The facilities team checks the meter every Monday.",
    ),
    (
        "Next steps",
        "Review schedule",
        "The engineering committee will review the pilot on 12 September. The committee will compare summer generation with electricity demand.",
        "12 September",
        "The expansion budget is still under review. No funding decision has been made.",
    ),
]
for i, (title, label, body, stat, note) in enumerate(sections):
    page = doc.new_page(width=550, height=720)
    ink = (0.10, 0.12, 0.21)
    purple = (0.35, 0.29, 0.86)
    page.draw_rect((0, 0, 550, 12), fill=purple, color=None)

    def line(x, y, s, size=13, bold=False, color=ink):
        page.insert_text(
            (x, y), s, fontname="hebo" if bold else "helv", fontsize=size, color=color
        )

    line(42, 65, "FACILITIES     /     RESEARCH BRIEF", 11, True, purple)
    line(42, 130, title, 32, True)
    line(42, 184, label, 17, True)
    page.insert_textbox(
        (42, 209, 503, 306), body, fontsize=15, lineheight=1.5, color=ink
    )
    page.draw_rect((42, 310, 508, 438), fill=(0.94, 0.93, 1), color=None)
    line(64, 388, stat, 34, True, purple)
    line(42, 502, "Field notes", 16, True)
    page.insert_textbox(
        (42, 530, 506, 620), note, fontsize=14, lineheight=1.6, color=ink
    )
    page.draw_line((42, 652), (508, 652), color=(0.82, 0.81, 0.9))
    line(42, 678, "Campus sustainability lab", 11)
    line(468, 678, f"{i + 1} / 3", 11)
doc.save(out / "Solar-pilot.pdf")
doc[1].get_pixmap(dpi=145).save(out / "Meter-scan.png")
for i in (1, 2):
    d = Document()
    d.add_heading("Library equipment loan", 0)
    d.add_paragraph(f"Loan period: {7 * i} days.")
    d.add_paragraph("Return equipment to the library help desk.")
    if i == 1:
        d.add_paragraph("A paper receipt is required.")
    else:
        d.add_paragraph("An email receipt is accepted.")
    d.save(out / f"Equipment-v{i}.docx")
(out / "Energy.csv").write_text(
    "Month,kWh,Reviewer\nMay,1960,Leela\nJune,2140,\nJuly,2320,Kabir\n"
)
