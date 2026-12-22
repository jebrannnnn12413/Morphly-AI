import {
  ArrowUp,
  ChevronRight,
  CircleHelp,
  CirclePlay,
  Clipboard,
  Clock3,
  FileStack,
  FolderOpen,
  Grid2X2,
  House,
  Image as Photo,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Upload,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useDropzone } from "react-dropzone";
import { Theme, useApp } from "../lib/App";
import { demoText, size } from "../lib/api";
import { Brand } from "./Art";
import { FolderArt, GameIcon } from "./FolderArt";
import { catalog, groups, Cards, Matches, quick } from "./Toolbox";
import Studios from "./Studios";
import { localOnly } from "../lib/mode";

const examples = [
  "Turn this PDF into a presentation…",
  "Convert these photos to a single PDF…",
  "Summarize this report in a Word file…",
  "Resize these images to 1080 pixels wide…",
];
async function sample(a: ReturnType<typeof useApp>, question?: string) {
  try {
    const res = await fetch("/Solar-pilot.pdf");
    if (!res.ok) throw Error();
    await a.upload(
      [
        new File([await res.blob()], "Solar-pilot.pdf", {
          type: "application/pdf",
        }),
      ],
      false,
      question || a.prompt || "How much electricity was generated in June?",
    );
  } catch {
    a.setNotice("Sample unavailable. Choose a file from your device.");
  }
}
export function UploadBox() {
  const a = useApp();
  const [n, change] = useState(0);
  const [paste, setPaste] = useState(false),
    [txt, setTxt] = useState("");
  const drop = useDropzone({
    onDrop: (l) => void a.upload(l, false, a.prompt),
    noClick: true,
    noKeyboard: true,
    disabled: !!a.busy,
  });
  const landing = a.screen === "Landing";
  const canSample =
    [
      "auto",
      "chat",
      "summary",
      "extract_pages",
      "split",
      "reorder",
      "delete_pages",
      "watermark",
      "rotate",
      "number",
      "notes",
      "slides",
      "quiz",
      "flashcards",
    ].includes(a.tool) ||
    (a.tool === "convert" &&
      ["", "docx", "png", "pptx", "txt"].includes(a.target));
  useEffect(() => {
    const timer = setInterval(
      () => change((i) => (i + 1) % examples.length),
      5600,
    );
    return () => clearInterval(timer);
  }, []);
  function doPaste(e: React.ClipboardEvent) {
    if (e.clipboardData.files.length) {
      e.preventDefault();
      void a.upload(Array.from(e.clipboardData.files), false, a.prompt);
      setPaste(false);
    }
  }
  return (
    <div
      {...drop.getRootProps({
        className: "uploader " + (drop.isDragActive ? "drag" : ""),
      })}
    >
      <div
        className="uploadTarget"
        onClick={() => !a.busy && a.input.current?.click()}
      >
        <FolderArt />
        <h2>
          {drop.isDragActive ? "Release to open" : "Drop your files here"}
        </h2>
        <p>
          {a.me?.demo ? "Sample files only" : "PDF, Word, Excel, images & more"}{" "}
          <span>·</span>{" "}
          {Math.round((a.me?.max || (localOnly ? 12 : 25) * 1048576) / 1048576)}{" "}
          MB each
        </p>
        <div className="uploadActions row">
          <button className="yellowBtn" disabled={!!a.busy}>
            <Upload size={17} />
            {a.busy || "Choose files"}
          </button>
          {landing || !canSample ? (
            <button
              className="paperBtn"
              onClick={(e) => {
                e.stopPropagation();
                setPaste(!paste);
              }}
              aria-expanded={paste}
            >
              <Clipboard size={16} />
              Paste
            </button>
          ) : (
            <button
              className="paperBtn"
              onClick={(e) => {
                e.stopPropagation();
                void sample(a);
              }}
            >
              Try sample
            </button>
          )}
        </div>
      </div>
      {paste && (
        <form
          className="pasteBox stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (txt.trim()) {
              void a.upload(
                [new File([txt], "Pasted-text.txt", { type: "text/plain" })],
                false,
                a.prompt,
              );
              setPaste(false);
            }
          }}
        >
          <textarea
            aria-label="Paste text or an image"
            autoFocus
            placeholder="Paste text or a screenshot here…"
            onPaste={doPaste}
            value={txt}
            onChange={(e) => setTxt(e.target.value)}
          />
          <div className="row">
            <button
              className="secondary"
              type="button"
              onClick={() => setPaste(false)}
            >
              Cancel
            </button>
            <button className="primary" disabled={!txt.trim()}>
              {localOnly ? "Open text" : "Upload text"}
            </button>
          </div>
        </form>
      )}
      {a.tool === "auto" && (
        <form
          className="commandBar row"
          onSubmit={(e) => {
            e.preventDefault();
            a.input.current?.click();
          }}
        >
          <Sparkles size={18} />
          <input
            aria-label="File command"
            placeholder={examples[n]}
            value={a.prompt}
            onChange={(e) => a.setPrompt(e.target.value)}
          />
          <button
            aria-label="Choose files for this request"
            title="Choose files for this request"
          >
            <Upload size={16} />
          </button>
        </form>
      )}
    </div>
  );
}

function Extras() {
  const a = useApp(),
    [question, set] = useState(
      "How much electricity did the panels generate in June?",
    );
  return (
    <>
      <section className="samplePane" id="demo">
        <div>
          <b className="overline">
            <Sparkles size={16} /> DOCUMENT CHAT
          </b>
          <h2>
            Ask a question.
            <br />
            Check the source.
          </h2>
          <p>
            Try a question about the sample report. Select a citation to see the
            passage on the original page.
          </p>
        </div>
        <div className="sampleSheet">
          <b className="row">
            <FileStack size={16} />
            Solar-pilot.pdf
          </b>
          <p>{demoText.split("\n\n").slice(1).join(" ")}</p>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              void sample(a, question);
            }}
          >
            <input
              aria-label="Sample question"
              value={question}
              onChange={(e) => set(e.target.value)}
            />
            <button
              disabled={!question.trim()}
              className="send"
              aria-label="Ask about sample"
            >
              <ArrowUp />
            </button>
          </form>
        </div>
      </section>
      <section className="instructions" id="how">
        <h2>How it works</h2>
        <ol>
          {[
            [
              "Choose your files",
              "Drop in documents, spreadsheets or images, or paste text from your clipboard.",
            ],
            [
              "Pick a tool",
              "Describe what you need or choose a tool to set the options yourself.",
            ],
            [
              "Check the result",
              "Review the preview and download a separate copy. Your original stays intact.",
            ],
          ].map(([title, desc], i) => (
            <li key={title}>
              <span>{i + 1}</span>
              <strong>{title}</strong>
              <p>{desc}</p>
            </li>
          ))}
        </ol>
        <div className="fileFormats">
          {Object.keys(a.me?.targets || {}).map((f) => (
            <span key={f}>{f.toUpperCase()}</span>
          ))}
        </div>
      </section>
      <section className="helpWrap" id="privacy">
        <div>
          <ShieldCheck size={31} />
          <h2>File privacy</h2>
          <p>
            {localOnly
              ? "This demo processes files in this browser. Download your results before reloading or closing the tab."
              : "The two studios edit files in your browser. Workspace tools process files on the Morphly server. Guest files expire after " +
                (a.me?.retention || 1) +
                " hour(s). Using a hosted AI provider sends your request and relevant text to that provider."}
          </p>
          <button className="textBtn" onClick={() => a.go("Settings")}>
            Privacy settings
          </button>
        </div>
        <div>
          <h2>Common questions</h2>
          {[
            [
              "Do I need an account?",
              localOnly
                ? "Morphly works in guest mode. Access to this private demo may require ChatGPT sign-in."
                : "You can start as a guest or sign in to save your work.",
            ],
            [
              "Which features use AI?",
              localOnly
                ? "This browser demo uses keyword search, source sentences and local file commands. The full project supports Gemini or Ollama and OCR."
                : "Search, OCR and extractive summaries work without an AI key. A configured Gemini or Ollama model adds generated answers, translation and planning.",
            ],
            [
              "Will my PDF layout stay the same?",
              "PDF Studio preserves the original page content. PDF to Word extracts editable text, while PDF to PowerPoint renders each page as an image.",
            ],
            [
              "Can I work with multiple files?",
              "Choose Batch processing in All tools to apply the same operation to several files. Use Create ZIP to bundle the results.",
            ],
          ].map(([q, ans]) => (
            <details key={q}>
              <summary className="between">
                {q}
                <Plus size={18} />
              </summary>
              <p>{ans}</p>
            </details>
          ))}
        </div>
      </section>
      <footer className="dashFoot between">
        <Brand home={() => window.scrollTo(0, 0)} />
        <p>Your files. Any format. Just ask.</p>
        <a href={localOnly ? "/Algorithms-lecture.txt" : "/docs"}>
          {localOnly ? "Sample lecture" : "API docs"}
        </a>
      </footer>
    </>
  );
}
function Introduction({ browse }: { browse: () => void }) {
  const a = useApp();
  return (
    <section className="intro">
      <div className="heroWords">
        <h1>
          <span>
            Every file.
            <svg
              viewBox="0 0 64 56"
              aria-hidden="true"
              width="55"
              fill="none"
              stroke="currentColor"
              strokeWidth="5.2"
              strokeLinecap="round"
            >
              <path d="m9 26 6-21m8 29L45 14M32 48l25-5" />
            </svg>
          </span>
          <br />
          Endless
          <br />
          <em>
            possibilities.
            <svg
              viewBox="0 0 430 24"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d="M4 14Q168-6 424 10L426 21Q198 8 8 24Z" fill="#ffcf3e" />
            </svg>
          </em>
        </h1>
        <p>
          {localOnly ? (
            <>
              Convert, edit, and chat with your files.
              <br />
              Everything runs right in your browser.
            </>
          ) : (
            <>
              Convert, edit, and chat with your files.
              <br />
              Tell Morphly what you need.
            </>
          )}
        </p>
        <div className="row">
          <button className="inkBtn" onClick={browse}>
            <Grid2X2 size={17} />
            Browse all tools
          </button>
          <button className="paperBtn" onClick={() => void sample(a)}>
            <CirclePlay size={18} />
            Try sample
          </button>
        </div>
      </div>
      <UploadBox />
    </section>
  );
}
function Directory({
  slug,
  visit,
}: {
  slug: string;
  visit: (s: string) => void;
}) {
  const a = useApp();
  const [query, set] = useState("");
  const fav = a.me?.prefs.favourites || [];
  const index = Number(slug.split("-")[1]);
  const pool =
    slug === "favorites"
      ? catalog.filter((t) => fav.includes(t.id))
      : groups[index]
        ? catalog.filter((t) => t.group === index)
        : catalog;
  const shown = pool.filter((t) => Matches(t, query));
  return (
    <div className="directory">
      <h1>
        {slug === "favorites" ? "Favorites" : groups[index]?.[0] || "All tools"}
      </h1>
      <label className="directorySearch row">
        <Search size={20} />
        <input
          type="search"
          value={query}
          onChange={(e) => set(e.target.value)}
          placeholder="Search tools and file formats"
          aria-label="Search tools and file formats"
        />
      </label>
      {slug !== "favorites" ? (
        <div className="filters row">
          {["All tools", ...groups.map((g) => g[0])].map((name, i) => (
            <button
              key={name}
              aria-pressed={i === 0 ? !groups[index] : index === i - 1}
              onClick={() => visit(i ? "tools-" + (i - 1) : "tools")}
            >
              {name}
            </button>
          ))}
        </div>
      ) : (
        <button
          className="paperBtn workflowLink"
          onClick={() => a.go("Favourites")}
        >
          Saved workflows
        </button>
      )}
      {shown.length ? (
        <Cards items={shown} />
      ) : (
        <div className="emptyView">
          <Star />
          <h2>{pool.length ? "No matching tools" : "Keep your tools here"}</h2>
          <p>
            {pool.length
              ? "Try another file type or tool name."
              : "Star a tool to add it to your favorites."}
          </p>
          <button className="inkBtn" onClick={() => visit("tools")}>
            Browse all tools
          </button>
        </div>
      )}
    </div>
  );
}
export default function Landing() {
  const a = useApp();
  const [slug, setSlug] = useState(""),
    [compact, toggle] = useState(false),
    [menu, setMenu] = useState(false);
  const visit = (s = "") => {
    setMenu(false);
    location.hash = s;
    setSlug(s);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  useEffect(() => {
    function update() {
      const s = location.hash.slice(1);
      setSlug(s);
      setMenu(false);
      if (["how", "privacy", "demo"].includes(s))
        requestAnimationFrame(() =>
          document.getElementById(s)?.scrollIntoView(),
        );
      else window.scrollTo({ top: 0, behavior: "instant" });
    }
    function close(e: KeyboardEvent) {
      if (e.key === "Escape") setMenu(false);
    }
    update();
    window.addEventListener("hashchange", update);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("hashchange", update);
      window.removeEventListener("keydown", close);
    };
  }, []);
  const studio = ["pdfstudio", "imagestudio"].includes(slug),
    dir = slug.startsWith("tools") || slug === "favorites";
  const name = studio
    ? slug === "pdfstudio"
      ? "PDF Studio"
      : "Image Studio"
    : dir
      ? slug === "favorites"
        ? "Favorites"
        : groups[Number(slug.split("-")[1])]?.[0] || "All tools"
      : "Dashboard";
  const find = () => {
    setMenu(false);
    a.setPalette("");
    a.setModal("palette");
  };
  const assistant = () => a.choose("auto", "", "AI Workspace");
  return (
    <main
      className={
        "dashboard" + (compact ? " narrow" : "") + (menu ? " menuOpen" : "")
      }
    >
      {menu && (
        <button
          className="navShade"
          aria-label="Dismiss menu"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className="rail">
        <div className="brandLine between">
          <Brand home={() => visit()} />
          <button
            className="icon"
            aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => {
              toggle(!compact);
              setMenu(false);
            }}
          >
            {compact ? <PanelLeftOpen /> : <PanelLeftClose />}
          </button>
          <button
            className="icon mobileOnly"
            onClick={() => setMenu(false)}
            aria-label="Close menu"
          >
            <X />
          </button>
        </div>
        <div className="railBody">
          <button className="railSearch" onClick={find} title="Search tools">
            <Search size={17} />
            <span>Search tools</span>
            <kbd>Ctrl K</kbd>
          </button>
          <nav aria-label="Main navigation">
            <button
              title="Home"
              className={!dir && !studio ? "on" : ""}
              onClick={() => visit()}
            >
              <House size={18} />
              <span>Home</span>
            </button>
            <button
              title="All tools"
              className={slug === "tools" ? "on" : ""}
              onClick={() => visit("tools")}
            >
              <Grid2X2 size={18} />
              <span>All tools</span>
            </button>
            <button title="My Files" onClick={() => a.go("My Files")}>
              <FolderOpen size={18} />
              <span>My files</span>
            </button>
            <button
              title="Recent Activity"
              onClick={() => a.go("Recent Activity")}
            >
              <Clock3 size={18} />
              <span>Recent</span>
            </button>
            <button
              title="Favorites"
              className={slug === "favorites" ? "on" : ""}
              onClick={() => visit("favorites")}
            >
              <Star size={18} />
              <span>Favorites</span>
            </button>
            <button className="mobileOnly" onClick={assistant}>
              <Sparkles size={18} />
              <span>AI Workspace</span>
            </button>
          </nav>
          <div className="railLabel">Tools</div>
          <nav aria-label="Tool categories">
            {groups.map(([label, Icon, c], i) => (
              <button
                title={label}
                key={label}
                className={slug === "tools-" + i ? "on" : ""}
                onClick={() => visit("tools-" + i)}
              >
                <i className={"tint " + c}>
                  <Icon size={15} />
                </i>
                <span>{label}</span>
                <small>{catalog.filter((t) => t.group === i).length}</small>
                <ChevronRight size={14} />
              </button>
            ))}
          </nav>
          <div className="railLabel">Studios</div>
          <nav aria-label="Studios">
            <button
              className={slug === "pdfstudio" ? "on" : ""}
              title="PDF Studio"
              onClick={() => visit("pdfstudio")}
            >
              <FileStack size={18} />
              <span>PDF Studio</span>
            </button>
            <button
              className={slug === "imagestudio" ? "on" : ""}
              title="Image Studio"
              onClick={() => visit("imagestudio")}
            >
              <Photo size={18} />
              <span>Image Studio</span>
            </button>
          </nav>
        </div>
        <div className="railEnd">
          <button
            className="cubeLink"
            title="Play cube"
            onClick={() => {
              setMenu(false);
              a.setModal("puzzle");
            }}
          >
            <GameIcon />
            <span>Play cube</span>
            <ChevronRight size={15} />
          </button>
          <nav>
            <button title="How it works" onClick={() => visit("how")}>
              <CircleHelp size={18} />
              <span>How it works</span>
            </button>
            <button title="Settings" onClick={() => a.go("Settings")}>
              <Settings size={18} />
              <span>Settings</span>
            </button>
          </nav>
        </div>
      </aside>
      <div className="dashMain">
        <header className="dashHead between">
          <div className="row">
            <button
              aria-label="Menu"
              className="icon mobileOnly"
              onClick={() => setMenu(true)}
            >
              <Menu />
            </button>
            <Brand home={() => visit()} />
            <strong>{name}</strong>
          </div>
          <div className="row headActions">
            <button
              className="mobileOnly icon"
              onClick={find}
              aria-label="Search tools"
            >
              <Search />
            </button>
            {localOnly || studio ? (
              <button className="privacyBtn" onClick={() => visit("privacy")}>
                <i />
                Local processing
              </button>
            ) : a.me?.email ? (
              <button
                className="ellipsis signedName"
                onClick={() => a.go("Settings")}
              >
                {a.me.name}
              </button>
            ) : (
              <button className="signin" onClick={() => a.setModal("login")}>
                Sign in
              </button>
            )}
            <Theme />
            <button
              className="headAI"
              aria-label="AI Workspace"
              onClick={assistant}
            >
              <Sparkles size={17} />
              <span>AI Workspace</span>
            </button>
          </div>
        </header>
        <div className="dashContent">
          {studio ? (
            <Studios key={slug} pdf={slug === "pdfstudio"} />
          ) : dir ? (
            <Directory slug={slug} key={slug} visit={visit} />
          ) : (
            <>
              <Introduction browse={() => visit("tools")} />
              <section className="shelf">
                <div className="sectionHead between">
                  <h2>
                    <Zap strokeWidth={2.1} fill="#ffd454" size={24} />
                    Quick tools
                  </h2>
                  <button onClick={() => visit("tools")}>
                    View all tools <ChevronRight size={16} />
                  </button>
                </div>
                <Cards items={quick} />
              </section>
              {!!a.files.length && (
                <section className="shelf">
                  <div className="sectionHead between">
                    <h2>
                      <Clock3 size={22} />
                      Recent files
                    </h2>
                    <button onClick={() => a.go("My Files")}>
                      My files <ChevronRight size={15} />
                    </button>
                  </div>
                  <div className="recentList">
                    {a.files.slice(0, 4).map((f) => (
                      <button key={f.id} onClick={() => a.open(f)}>
                        <i className="tint gold">
                          <FolderOpen size={18} />
                        </i>
                        <span className="ellipsis">{f.name}</span>
                        <small>{size(f.size)}</small>
                      </button>
                    ))}
                  </div>
                </section>
              )}
              <Extras />
            </>
          )}
        </div>
      </div>
    </main>
  );
}
