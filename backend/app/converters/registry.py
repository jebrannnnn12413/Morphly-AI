from zipfile import ZIP_DEFLATED, ZipFile

from ..storage import Problem
from .data import table_file
from .documents import editable_doc, export, office
from .extract import full_text, pages
from .images import image_file, image_pdf
from .inspectors import IMAGES
from .pdfs import edit_pdf, merge, selected
from .slides import page_deck

TARGETS = {
    "pdf": ["docx", "txt", "pptx", "xlsx", "png", "jpg", "webp"],
    "docx": ["pdf", "txt"],
    "doc": ["pdf", "docx"],
    "ppt": ["pptx", "pdf"],
    "pptx": ["pdf", "txt"],
    "rtf": ["docx", "pdf"],
    "xlsx": ["pdf", "csv", "json", "txt"],
    "csv": ["xlsx", "json", "pdf", "txt"],
    "json": ["csv", "xlsx", "txt"],
    "txt": ["pdf", "docx", "md"],
    "md": ["pdf", "docx", "txt"],
    "html": ["pdf", "docx", "txt"],
}
for ext in IMAGES | {"svg"}:
    TARGETS[ext] = ["pdf", "png", "jpg", "webp", "txt"] + sorted(
        IMAGES - {"png", "jpg", "webp"}
    )
PDF_TOOLS = {
    "split",
    "rotate",
    "delete_pages",
    "extract_pages",
    "reorder",
    "number",
    "watermark",
    "images",
    "protect",
    "unlock",
    "compress",
}
IMAGE_TOOLS = {
    "clean",
    "resize",
    "crop",
    "rotate",
    "compress",
    "grayscale",
    "background",
}


def archive(paths, dest):
    with ZipFile(dest, "w", ZIP_DEFLATED) as z:
        for i, p in enumerate(paths):
            z.write(p, f"{i + 1:02}-{p.name}")
    return dest


def convert(paths, folder, opt, password=""):
    """Run a validated tool on copies, always writing fresh outputs."""
    tool = opt.tool
    out = []
    if tool == "archive":
        return [archive(paths, folder / "Files.zip")]
    if tool == "merge":
        dest = folder / "Merged.pdf"
        if all(p.suffix[1:] in IMAGES | {"svg"} for p in paths):
            image_pdf(paths, dest, opt)
        else:
            parts = []
            for i, p in enumerate(paths):
                if p.suffix == ".pdf":
                    parts.append(p)
                elif p.suffix in (".doc", ".docx", ".pptx", ".xlsx"):
                    parts.append(folder / f"part-{i}.pdf")
                    office(p, parts[-1])
                else:
                    raise Problem("Select PDFs, Office documents or a set of images.")
            merge(parts, dest)
        return [dest]
    if (
        opt.target == "pdf"
        and len(paths) > 1
        and all(p.suffix[1:] in IMAGES | {"svg"} for p in paths)
    ):
        dest = folder / "Images.pdf"
        image_pdf(paths, dest, opt)
        return [dest]
    for i, p in enumerate(paths):
        ext = p.suffix[1:]
        target = opt.target
        if tool in ("tables", "chart"):
            target = "xlsx"
        elif tool == "ocr":
            target = "txt"
        elif tool == "searchable" or (ext == "pdf" and tool in PDF_TOOLS):
            target = "pdf"
        elif tool in IMAGE_TOOLS:
            target = target or ("png" if tool == "background" or ext == "svg" else ext)
        if tool == "convert" and target not in TARGETS.get(ext, []):
            raise Problem(f"Choose a compatible output format for {ext.upper()}.")
        dest = folder / (p.stem[:96] + "-" + tool + "." + target)
        if tool == "searchable" and ext in IMAGES | {"pdf", "svg"}:
            out += edit_pdf(p, dest, opt, password)
        elif tool == "ocr" or (target == "txt" and tool == "convert"):
            if ext == "pdf" and opt.pages:
                content = pages(p)
                export(
                    "\n\n".join(content[n] for n in selected(opt.pages, len(content))),
                    dest,
                )
            else:
                export(full_text(p), dest)
            out.append(dest)
        elif tool in ("tables", "chart") or (
            tool == "convert" and target in ("json", "csv", "xlsx")
        ):
            if ext not in ("pdf", "json", "csv", "xlsx"):
                raise Problem("Choose a PDF or spreadsheet.")
            table_file(p, dest, tool == "chart")
            out.append(dest)
        elif ext == "pdf" and (tool in PDF_TOOLS or tool == "convert"):
            if target == "docx":
                editable_doc(p, dest)
            elif target == "pptx":
                page_deck(p, dest, opt)
            else:
                out += edit_pdf(p, dest, opt, password)
                continue
            out.append(dest)
        elif ext in IMAGES | {"svg"} and tool in IMAGE_TOOLS | {"convert"}:
            if target == "pdf":
                image_pdf([p], dest, opt)
            else:
                image_file(p, dest, opt)
            out.append(dest)
        elif tool == "convert":
            if ext in ("doc", "ppt", "xlsx", "pptx", "rtf", "docx"):
                office(p, dest)
            else:
                export(full_text(p), dest)
            out.append(dest)
        else:
            raise Problem("Choose a tool that matches the selected files.")
    return out
