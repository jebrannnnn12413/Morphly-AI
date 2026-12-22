import io
import re

import pymupdf as fitz
from PIL import Image

from ..storage import Problem
from .extract import ocr, raster
from .inspectors import IMAGES, pdf


def selected(spec, count):
    if not spec:
        return list(range(count))
    result = []
    for group in spec.split(","):
        match = re.fullmatch(r"\s*(\d{1,4})(?:\s*-\s*(\d{1,4}))?\s*", group)
        if not match:
            raise Problem("Use page numbers like 1,3-5.")
        a = int(match[1])
        b = int(match[2] or a)
        if not 1 <= a <= b <= count:
            raise Problem(f"Choose pages between 1 and {count}.")
        result.extend(range(a - 1, b))
    if len(set(result)) != len(result):
        raise Problem("Each page may appear only once.")
    return result


def merge(paths, dest):
    with fitz.open() as doc:
        for path in paths:
            with pdf(path) as part:
                if len(part) + len(doc) > 400:
                    raise Problem("Merged PDF exceeds 400 pages.")
                doc.insert_pdf(part)
        doc.save(dest, garbage=4, deflate=True)


def searchable(path, dest):
    with fitz.open() as out:
        if path.suffix == ".pdf":
            with pdf(path) as src:
                for i, p in enumerate(src):
                    if p.get_text().strip():
                        out.insert_pdf(src, from_page=i, to_page=i)
                    else:
                        with fitz.open(
                            stream=ocr(raster(p, 200).tobytes("png"), "pdf"),
                            filetype="pdf",
                        ) as scan:
                            out.insert_pdf(scan)
        else:
            from .inspectors import read_image

            buf = io.BytesIO()
            read_image(path).save(buf, "PNG")
            with fitz.open(stream=ocr(buf.getvalue(), "pdf"), filetype="pdf") as scan:
                out.insert_pdf(scan)
        if not any(p.get_text().strip() for p in out):
            raise Problem("No text detected. Try a clearer image.")
        out.save(dest, deflate=True)


def edit_pdf(path, dest, opt, password):
    tool = opt.tool
    if tool == "searchable":
        searchable(path, dest)
        return [dest]
    with pdf(path, password) as doc:
        indices = selected(opt.pages, len(doc))
        result = []
        if tool in ("split", "images") or dest.suffix[1:] in IMAGES:
            for i in indices:
                page = doc[i]
                if tool == "split":
                    part = dest.with_stem(f"{dest.stem}-p{i + 1}")
                    with fitz.open() as out:
                        out.insert_pdf(doc, from_page=i, to_page=i)
                        out.save(part)
                    result.append(part)
                elif tool == "images":
                    for j, entry in enumerate(page.get_images()):
                        obj = doc.extract_image(entry[0])
                        part = dest.with_name(f"{dest.stem}-p{i + 1}-{j + 1}.png")
                        Image.open(io.BytesIO(obj["image"])).save(part)
                        result.append(part)
                else:
                    part = dest.with_stem(f"{dest.stem}-p{i + 1}")
                    pix = raster(page, opt.dpi)
                    Image.frombytes("RGB", (pix.width, pix.height), pix.samples).save(
                        part, quality=opt.quality
                    )
                    result.append(part)
                if len(result) > 400:
                    raise Problem("Extract fewer images.")
            if not result:
                raise Problem("No embedded images found.")
            return result
        if tool in ("extract_pages", "reorder", "delete_pages"):
            if not opt.pages:
                raise Problem("Specify page numbers first.")
            if tool == "delete_pages":
                indices = [i for i in range(len(doc)) if i not in indices]
                if not indices:
                    raise Problem("Keep at least one page.")
            if tool == "reorder" and len(indices) != len(doc):
                raise Problem("Include every page when reordering.")
            doc.select(indices)
        elif tool in ("rotate", "watermark", "number"):
            for i in indices:
                p = doc[i]
                if tool == "rotate":
                    p.set_rotation((p.rotation + opt.angle) % 360)
                elif tool == "number":
                    p.insert_text(
                        (p.rect.width / 2, p.rect.height - 18), str(i + 1), fontsize=10
                    )
                else:
                    if not opt.label:
                        raise Problem("Enter a watermark.")
                    sz = min(
                        54,
                        p.rect.width
                        * 0.8
                        / fitz.get_text_length(opt.label, fontsize=1),
                    )
                    p.insert_text(
                        (
                            (
                                p.rect.width
                                - fitz.get_text_length(opt.label, fontsize=sz)
                            )
                            / 2,
                            p.rect.height / 2,
                        ),
                        opt.label,
                        fontsize=sz,
                        fill_opacity=0.24,
                        color=(0.28, 0.25, 0.72),
                    )
        kwargs = {}
        if tool == "protect":
            if len(password) < 6:
                raise Problem("Enter a PDF password with at least 6 characters.")
            kwargs = dict(
                encryption=fitz.PDF_ENCRYPT_AES_256, user_pw=password, owner_pw=password
            )
        if tool == "compress" and hasattr(doc, "rewrite_images"):
            doc.rewrite_images(
                dpi_threshold=opt.dpi + 20, dpi_target=opt.dpi, quality=opt.quality
            )
        doc.save(
            dest,
            garbage=4,
            deflate=True,
            deflate_images=True,
            deflate_fonts=True,
            **kwargs,
        )
        return [dest]
