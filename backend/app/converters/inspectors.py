import io
import json
import re
import zipfile
from html.parser import HTMLParser
from pathlib import Path

import pymupdf as fitz
from defusedxml.ElementTree import fromstring
from PIL import Image, ImageOps

from ..storage import Problem

try:
    import pillow_heif

    pillow_heif.register_heif_opener()
except ImportError:
    pass
Image.MAX_IMAGE_PIXELS = 32_000_000
Image.init()
IMAGES = {
    k.lower().strip(".")
    for k in Image.registered_extensions()
    if k.lower().strip(".")
    in "jpg jpeg png webp bmp tif tiff gif ico heic avif".split()
}
TEXT = {"txt", "md", "html", "csv", "json"}
OFFICE = {
    "docx": "word/document.xml",
    "pptx": "ppt/presentation.xml",
    "xlsx": "xl/workbook.xml",
}
SUPPORTED = TEXT | IMAGES | set(OFFICE) | {"pdf", "svg", "doc", "ppt", "rtf"}


def pdf(path, password=""):
    doc = fitz.open(path)
    if doc.needs_pass and not doc.authenticate(password):
        doc.close()
        raise Problem("This PDF needs its correct password. Use Unlock PDF first.")
    if not doc.is_pdf or not 1 <= len(doc) <= 400:
        raise Problem("Choose a valid PDF with 1 to 400 pages.")
    return doc


def svg_data(path):
    if path.stat().st_size > 2_000_000:
        raise Problem("SVG is too large.")
    data = path.read_bytes()
    root = fromstring(data)
    if root.tag.split("}")[-1] != "svg":
        raise Problem("Expected SVG.")
    allowed = "svg g rect path circle ellipse polygon polyline line text tspan defs linearGradient radialGradient stop title desc".split()
    for i, node in enumerate(root.iter()):
        if i > 10000 or node.tag.split("}")[-1] not in allowed:
            raise Problem("Use a simple SVG with shapes and text only.")
        for k, v in node.attrib.items():
            if k.lower().endswith(("href", "src", "base", "style")) or re.search(
                r"url\s*\(|@|\\", v, re.I
            ):
                raise Problem("SVG links and external resources are disabled.")
    return data


def read_image(path):
    if path.suffix == ".svg":
        import cairosvg

        path = io.BytesIO(
            cairosvg.svg2png(
                bytestring=svg_data(path), output_width=1600, output_height=1600
            )
        )
    with Image.open(path) as image:
        if image.width * image.height > 32_000_000:
            raise Problem("Images must be under 32 megapixels.")
        return ImageOps.exif_transpose(image).convert("RGBA")


def check_office(path, ext):
    with zipfile.ZipFile(path) as z:
        entries = z.infolist()
        if len(entries) > 5000 or sum(i.file_size for i in entries) > 100 * 1024**2:
            raise Problem("The expanded Office file exceeds the safety limit.")
        if OFFICE[ext] not in z.namelist() or "[Content_Types].xml" not in z.namelist():
            raise Problem("Extension and Office data do not match.")
        for part in entries:
            name = part.filename.lower()
            if (
                any(
                    x in name
                    for x in ("vba", "activex", "embeddings/", "externallinks/", "../")
                )
                or part.flag_bits & 1
            ):
                raise Problem(
                    "Embedded objects, macros and encrypted packages are disabled."
                )
            if name.endswith(".rels"):
                for link in fromstring(z.read(part)):
                    if link.get("TargetMode") == "External" and not link.get(
                        "Type", ""
                    ).endswith("/hyperlink"):
                        raise Problem("External Office resources are disabled.")
        fromstring(z.read(OFFICE[ext]))


def validate(path: Path):
    """Check the bytes before accepting an upload into a workspace."""
    ext = path.suffix[1:]
    if ext not in SUPPORTED:
        raise Problem("This file format is not supported.")
    if not path.stat().st_size:
        raise Problem("The file is empty.")
    try:
        if ext in IMAGES:
            with Image.open(path) as im:
                if (
                    im.format != Image.registered_extensions()["." + ext]
                    or im.width * im.height > 32_000_000
                ):
                    raise Problem("Image type mismatch or image larger than 32 MP.")
                im.verify()
            read_image(path)
        elif ext == "svg":
            svg_data(path)
        elif ext == "pdf":
            with fitz.open(path) as doc:
                if not doc.is_pdf or len(doc) not in range(1, 401):
                    raise Problem("Use a valid PDF of up to 400 pages.")
        elif ext in OFFICE:
            check_office(path, ext)
        elif ext in ("doc", "ppt"):
            import olefile

            with olefile.OleFileIO(path) as ole:
                if not ole.exists(
                    "WordDocument" if ext == "doc" else "PowerPoint Document"
                ) or any(
                    re.search("vba|macro|objectpool", "/".join(p), re.I)
                    for p in ole.listdir()
                ):
                    raise Problem("Invalid legacy file or macros detected.")
        elif ext == "rtf":
            raw = path.read_bytes().lower()
            if not raw.startswith(b"{\\rtf") or re.search(
                rb"\\(object|field|include|objdata)", raw
            ):
                raise Problem("Use a simple RTF without embedded objects or fields.")
        else:
            s = path.read_text("utf-8-sig")
            if not s.strip() or "\0" in s:
                raise Problem("Choose a non-empty UTF-8 text file.")
            if ext == "json":
                json.loads(s)
    except Problem:
        raise
    except Exception as e:
        raise Problem(
            "The file is damaged or its contents don't match its extension."
        ) from e


class PlainHTML(HTMLParser):
    def __init__(self):
        super().__init__()
        self.skip = False
        self.lines = []

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "head"):
            self.skip = True
        if tag in ("br", "p", "div", "li", "tr", "h1", "h2", "h3"):
            self.lines.append("\n")

    def handle_endtag(self, tag):
        if tag in ("script", "style", "head"):
            self.skip = False

    def handle_data(self, data):
        if not self.skip:
            self.lines.append(data)
