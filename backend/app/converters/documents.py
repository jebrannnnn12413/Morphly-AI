import html
import os
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

import pymupdf as fitz
from docx import Document
from docx.shared import Pt

from ..config import env
from ..storage import Problem
from .extract import pages


def office(src, dest):
    exe = env("SOFFICE") or shutil.which("soffice") or shutil.which("libreoffice")
    if not exe:
        raise Problem("Install LibreOffice or set SOFFICE to its executable path.")
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        profile = root / "profile"
        (profile / "user").mkdir(parents=True)
        (profile / "user/registrymodifications.xcu").write_text(
            '<oor:items xmlns:oor="http://openoffice.org/2001/registry"><item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item></oor:items>'
        )
        target = dest.suffix[1:]
        result = subprocess.run(
            [
                exe,
                "-env:UserInstallation=" + profile.as_uri(),
                "--headless",
                "--norestore",
                "--nodefault",
                "--nolockcheck",
                "--convert-to",
                target,
                "--outdir",
                str(root),
                str(src.resolve()),
            ],
            cwd=root,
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
                    "USERPROFILE",
                    "SystemRoot",
                    "SYSTEMROOT",
                    "WINDIR",
                    "APPDATA",
                    "LOCALAPPDATA",
                    "LD_LIBRARY_PATH",
                )
            },
            timeout=90,
            capture_output=True,
        )
        out = root / (src.stem + "." + target)
        if result.returncode or not out.is_file():
            raise Problem(
                "LibreOffice couldn't convert this file. Check its format or try exporting from the original app."
            )
        shutil.copyfile(out, dest)


def export(text, dest, title=""):
    if not text.strip():
        raise Problem("There is no text to export.")
    if dest.suffix in (".txt", ".md"):
        dest.write_text(text, "utf8")
        return
    if dest.suffix == ".docx":
        doc = Document()
        doc.styles["Normal"].font.size = Pt(11)
        if title:
            doc.add_heading(title, 0)
        for line in text.splitlines():
            if line.startswith("#"):
                doc.add_heading(
                    line.lstrip("# "), min(3, len(line) - len(line.lstrip("#")))
                )
            elif line.startswith(("- ", "* ")):
                doc.add_paragraph(line[2:], style="List Bullet")
            else:
                doc.add_paragraph(line)
        doc.save(dest)
    elif dest.suffix == ".pdf":
        content = f"<h1>{html.escape(title)}</h1>" if title else ""
        for line in text.splitlines():
            tag = "h2" if line.startswith("#") else "p"
            content += f"<{tag}>" + html.escape(line.lstrip("# ")) + f"</{tag}>"
        story = fitz.Story(
            content,
            user_css="body{font-family:sans-serif;color:#232536;font-size:11pt;line-height:1.35}h1,h2{color:#5349cf}p{margin:0 0 6pt}",
        )
        with fitz.DocumentWriter(str(dest)) as writer:
            for i in range(400):
                rect = fitz.paper_rect("a4")
                device = writer.begin_page(rect)
                more, _ = story.place(rect + (46, 50, -46, -50))
                story.draw(device)
                writer.end_page()
                if not more:
                    break
            else:
                raise Problem("Output exceeds 400 pages.")
    else:
        raise Problem("Choose PDF, DOCX, Markdown or TXT for text export.")


def editable_doc(path, dest):
    doc = Document()
    for i, text in enumerate(pages(path)):
        if i:
            doc.add_page_break()
        doc.add_paragraph(text)
    if not any(p.text.strip() for p in doc.paragraphs):
        raise Problem("No editable text detected.")
    doc.save(dest)
