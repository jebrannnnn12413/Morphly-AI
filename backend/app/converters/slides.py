import io
import textwrap

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.util import Inches, Pt

from ..storage import Problem
from .extract import raster
from .inspectors import pdf
from .pdfs import selected


def page_deck(path, dest, opt):
    deck = Presentation()
    with pdf(path) as doc:
        for i in selected(opt.pages, len(doc)):
            pix = raster(doc[i], opt.dpi)
            slide = deck.slides.add_slide(deck.slide_layouts[6])
            ratio = min(deck.slide_width / pix.width, deck.slide_height / pix.height)
            w, h = int(pix.width * ratio), int(pix.height * ratio)
            slide.shapes.add_picture(
                io.BytesIO(pix.tobytes("png")),
                (deck.slide_width - w) // 2,
                (deck.slide_height - h) // 2,
                w,
                h,
            )
    deck.save(dest)


def deck(outline, dest, opt):
    if len(outline) != opt.count:
        raise Problem("The model returned a different slide count. Try a smaller deck.")
    prs = Presentation()
    prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
    accent = {"Indigo": "5547D4", "Forest": "15715A", "Onyx": "262C3A"}[opt.theme]
    for i, item in enumerate(outline):
        s = prs.slides.add_slide(prs.slide_layouts[6])
        dark = i % 4 == 0
        bg = accent if dark else "F8F8FC"
        ink = "FFFFFF" if dark else "202334"
        s.background.fill.solid()
        s.background.fill.fore_color.rgb = RGBColor.from_string(bg)

        def label(text, x, y, w, h, size, color, bold=False):
            box = s.shapes.add_textbox(*map(Inches, (x, y, w, h)))
            tf = box.text_frame
            tf.word_wrap = True
            tf.text = text
            for p in tf.paragraphs:
                p.font.name = "Calibri" if opt.style != "Academic" else "Georgia"
                p.font.size = Pt(size)
                p.font.bold = bold
                p.font.color.rgb = RGBColor.from_string(color)

        label(
            f"{opt.audience.upper()[:40]}     /     {i + 1:02}   OF   {len(outline):02}",
            0.75,
            0.55,
            11,
            0.5,
            13,
            ink if dark else accent,
            True,
        )
        title = textwrap.shorten(item["title"], width=74, placeholder="…")
        label(title, 0.75, 1.25, 11.75, 1.6, 33, ink, True)
        bullets = item["points"]
        if not bullets:
            raise Problem("Slide content missing. Retry generation.")
        if i % 2 and len(bullets) <= 3:
            for j, line in enumerate(bullets):
                x = 0.75 + j * 12 / len(bullets)
                label(f"0{j + 1}", x, 3, 3, 0.6, 22, accent, True)
                label(
                    textwrap.shorten(line, 115, placeholder="…"),
                    x,
                    3.8,
                    11.5 / len(bullets),
                    2.8,
                    17,
                    ink,
                )
        else:
            for j, line in enumerate(bullets[:4]):
                label(
                    "•  " + textwrap.shorten(line, 114, placeholder="…"),
                    0.8,
                    3 + j * 0.93,
                    11.6,
                    0.9,
                    18,
                    ink,
                )
        if opt.notes:
            s.notes_slide.notes_text_frame.text = (
                item.get("notes", "") + "\n" + "\n".join(bullets)
            )
    prs.save(dest)
