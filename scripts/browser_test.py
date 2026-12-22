import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parent.parent
shots = root / "docs"
url = "http://127.0.0.1:8173"


def studios(page):
    import pymupdf
    from PIL import Image

    page.set_default_timeout(16000)
    page.goto(url)
    page.wait_for_timeout(650)
    page.get_by_label("Star PDF to Word", exact=True).click()
    expect(page.get_by_label("Unstar PDF to Word")).to_be_visible()
    page.get_by_title("Favorites").click()
    expect(page.locator(".cardShelf .toolTile")).to_have_count(1)
    page.locator(".cardShelf .tileAction").click()
    expect(page.locator(".welcome h2")).to_have_text("PDF to Word")
    page.get_by_title("Home", exact=True).click()
    page.get_by_title("PDF Studio").click()
    page.get_by_text("Try sample", exact=True).click()
    expect(page.locator(".sheetCard")).to_have_count(3, timeout=18000)
    page.get_by_label("Move left page 2").click()
    page.get_by_label("Duplicate page 1").click()
    page.get_by_label("Rotate page 2").click()
    page.get_by_label("Remove page 4").click()
    page.get_by_label("Undo", exact=True).click()
    expect(page.locator(".sheetCard")).to_have_count(4)
    page.get_by_label("Redo", exact=True).click()
    expect(page.locator(".sheetCard")).to_have_count(3)
    page.wait_for_timeout(700)
    page.screenshot(path=shots / "pdf-studio.png")
    with page.expect_download() as doc:
        page.get_by_text("Download PDF", exact=True).click()
    with pymupdf.open(doc.value.path(), filetype="pdf") as output:
        print("Rotations", [p.rotation for p in output])
        assert [p.rotation for p in output] == [0, 90, 0]
        assert "2,140" in output[0].get_text() and "2,140" in output[1].get_text()
        assert "Campus solar pilot" in output[2].get_text()
    page.get_by_title("Image Studio").click()
    page.get_by_text("Try sample", exact=True).click()
    expect(page.locator(".weight b")).to_be_visible()
    page.get_by_text("50%", exact=True).click()
    page.get_by_label("Quality", exact=False).fill("63")
    page.get_by_label("Compare original and export").fill("72")
    expect(page.locator(".weight")).to_contain_text("800 × 500 px")
    page.wait_for_timeout(400)
    page.screenshot(path=shots / "image-studio.png")
    with page.expect_download() as img:
        page.get_by_text("Download image", exact=True).click()
    with Image.open(img.value.path()) as picture:
        assert picture.size == (800, 500) and picture.format == "WEBP"
        picture.load()
    page.get_by_text("Upload to workspace", exact=True).click()
    expect(page.locator(".filetitle")).to_contain_text("Blue-ridge-800w.webp")
    page.get_by_label("Edit in Image Studio").click()
    expect(page.locator(".weight")).to_contain_text("800 × 500 px")
    print(
        "PASS category favorite, PDF editing, undo, redo, PDF content, rotations, resize, compression, WebP download and workspace import"
    )
    page.close()


def exercise(page):
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.set_default_timeout(15000)
    page.goto(url)
    page.wait_for_timeout(1050)
    page.screenshot(path=shots / "landing.png")
    page.get_by_label("File command").fill(
        "How much electricity was generated in June?"
    )
    page.locator("input[type=file]").set_input_files(
        root / "sample_files/Solar-pilot.pdf"
    )
    page.locator(".answer").first.wait_for()
    page.locator(".citation").first.click()
    page.wait_for_timeout(650)
    page.screenshot(path=shots / "workspace.png")
    print("Answer:", page.locator(".answerText").first.inner_text())
    expect(page.locator(".viewerbar")).to_contain_text("2 / 3")
    page.get_by_label("Current tool").select_option("convert")
    page.get_by_label("Output format").select_option("docx")
    page.locator(".assistantContent>.primary").click()
    with page.expect_download() as download:
        page.get_by_title("Download result").first.click()
    from docx import Document

    assert "2,140" in "\n".join(
        p.text for p in Document(download.value.path()).paragraphs
    )
    page.get_by_text("Play cube").first.click()
    page.locator("canvas").wait_for()
    page.wait_for_timeout(1000)
    page.screenshot(path=shots / "cube.png")
    page.locator(".turns button").first.click()
    expect(page.get_by_text("1 move")).to_be_visible()
    page.wait_for_timeout(450)
    page.get_by_text("Undo", exact=True).click()
    expect(page.get_by_text("Solved!", exact=True)).to_be_visible()
    page.get_by_text("Scramble", exact=True).click()
    expect(page.get_by_text("Scrambled", exact=True)).to_be_visible(timeout=30000)
    page.get_by_text("Solve", exact=True).click()
    expect(page.get_by_text("Auto-solved", exact=True)).to_be_visible(timeout=30000)
    page.get_by_label("Close game").click()
    page.keyboard.press("Control+k")
    page.get_by_placeholder("Find a tool…").fill("Split")
    page.locator(".palette .searchResult").first.click()
    expect(page.get_by_label("Current tool")).to_have_value("split")
    page.reload()
    expect(page.locator(".job").first).to_be_visible()
    page.get_by_label("Toggle theme").click()
    page.wait_for_timeout(400)
    page.screenshot(path=shots / "dark.png")
    assert not errors, errors
    print(
        "PASS desktop upload, local retrieval, page citation, DOCX download, cube, keyboard, refresh and dark mode"
    )


def workflows(page):
    page.set_default_timeout(18000)
    page.goto(url)
    page.get_by_text("Sign in", exact=True).first.click()
    page.get_by_text("Create an account", exact=True).click()
    page.locator("input[name=email]").fill("study@example.test")
    page.locator("input[name=password]").fill("test-only-passphrase")
    page.locator("form.modal .primary").click()
    expect(page.locator(".profile")).to_contain_text("study@example.test")
    page.get_by_title("Document Comparison", exact=True).click()
    files = [root / f"sample_files/Equipment-v{i}.docx" for i in [1, 2]]
    page.locator("input[type=file]").set_input_files(files)
    page.locator(".assistantContent>.primary").click()
    expect(page.locator(".change").first).to_contain_text("14 days")
    page.get_by_title("Batch Processing").click()
    page.get_by_label("Output format").select_option("txt")
    page.get_by_label("Save workflow").click()
    page.get_by_placeholder("Workflow name").fill("Plain text")
    page.get_by_text("Save", exact=True).click()
    page.get_by_title("Favourites").click()
    page.get_by_text("Plain text", exact=True).click()
    expect(page.get_by_label("Output format")).to_have_value("txt")
    page.get_by_text("Process each file separately").click()
    page.locator(".assistantContent>.primary").click()
    expect(page.locator(".job .completed")).to_have_count(3, timeout=30000)
    page.get_by_role("button", name="Create ZIP", exact=True).click()
    expect(page.locator(".job").first).to_contain_text("Files.zip", timeout=20000)
    page.get_by_title("Settings", exact=True).click()
    page.get_by_text("Sign out", exact=True).click()
    expect(page.locator(".signin")).to_be_visible()
    print("PASS registration, comparison, workflow replay, two jobs, ZIP and sign out")


def mobile(page):
    page.goto(url)
    page.wait_for_timeout(950)
    page.screenshot(path=shots / "mobile.png")
    for w in (360, 390, 768, 1024):
        page.set_viewport_size({"width": w, "height": 844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), w
    page.set_viewport_size({"width": 390, "height": 844})
    page.get_by_label("Menu", exact=True).click()
    page.locator(".rail").get_by_text("AI Workspace").click()
    page.get_by_label("Open navigation").click()
    page.get_by_title("My Files").click()
    expect(page.get_by_text("All files")).to_be_visible()
    print("PASS mobile navigation and responsive widths")


with tempfile.TemporaryDirectory() as folder:
    proc = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "app.main:app",
            "--port",
            "8173",
            "--no-access-log",
        ],
        cwd=root / "backend",
        env={
            **os.environ,
            "STORAGE_PATH": folder,
            "SECRET_KEY": "temporary-test-only",
            "DATABASE_URL": "sqlite:///" + folder + "/test.db",
            "REDIS_URL": "",
            "APP_URL": url,
            "SECURE_COOKIE": "0",
            "EMBEDDING_MODEL": "local",
            "GEMINI_API_KEY": "",
            "S3_BUCKET": "",
            "SAMPLES_ONLY": "0",
            "OLLAMA_URL": "",
        },
    )
    try:
        for i in range(70):
            try:
                if httpx.get(url, trust_env=False).status_code == 200:
                    break
            except httpx.HTTPError:
                pass
            time.sleep(0.2)
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=os.getenv("TEST_CHROMIUM"),
                args=[
                    "--no-sandbox",
                    "--enable-unsafe-swiftshader",
                    "--use-angle=swiftshader",
                ],
            )
            studios(browser.new_page(viewport={"width": 1366, "height": 900}))
            mobile(
                browser.new_page(
                    viewport={"width": 390, "height": 844},
                    is_mobile=True,
                    has_touch=True,
                )
            )
            page = browser.new_page(viewport={"width": 1440, "height": 940})
            try:
                exercise(page)
                workflows(browser.new_page(viewport={"width": 1280, "height": 850}))
            except Exception:
                print(page.locator("body").inner_text()[-1200:])
                page.screenshot(path=Path(folder) / "failure.png")
                raise
            browser.close()
    finally:
        proc.terminate()
        proc.wait(timeout=20)
