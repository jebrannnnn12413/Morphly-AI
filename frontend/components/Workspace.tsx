import { useState, useEffect } from "react";
import {
  Home,
  ArrowLeftRight,
  MessageSquareText,
  Sparkles,
  Files,
  FileText,
  Images,
  Columns2,
  Layers,
  History as Clock,
  Star,
  Settings,
  Plus,
  Search,
  Box,
  PanelLeftClose,
  Menu,
  X,
  PanelRightClose,
  PanelRightOpen,
  Trash2,
  Download,
  LogOut,
} from "lucide-react";
import { useApp, Theme } from "../lib/App";
import {
  api,
  link,
  size,
  tools,
  pdfTools,
  imageTools,
  isActive,
} from "../lib/api";
import { Brand, Paper } from "./Art";
import { catalog, launch } from "./Toolbox";
import { GameIcon } from "./FolderArt";
import { UploadBox } from "./Landing";
import { History } from "./Results";
import Preview from "./Preview";
import { Controls } from "./Controls";
const links: [string, typeof Home, string?][] = [
  ["Home", Home, "auto"],
  ["Convert Files", ArrowLeftRight, "convert"],
  ["Chat with Documents", MessageSquareText, "chat"],
  ["AI Workspace", Sparkles, "auto"],
  ["PDF Tools", FileText, "merge"],
  ["Image Tools", Images, "resize"],
  ["Document Comparison", Columns2, "compare"],
  ["Batch Processing", Layers, "convert"],
  ["My Files", Files],
  ["Recent Activity", Clock],
  ["Favourites", Star],
  ["Settings", Settings],
];
function SettingsPane() {
  const a = useApp();
  const [name, set] = useState(a.me?.name || "");
  return (
    <div className="settings stack">
      <h2>Profile & privacy</h2>
      <p>{a.me?.email || "Guest workspace"}</p>
      <label>
        Display name
        <input
          maxLength={60}
          value={name}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="between">
        <button
          className="primary"
          onClick={async () => {
            await a.prefs({}, name);
          }}
        >
          Save name
        </button>
        <div className="row">
          Theme <Theme />
        </div>
      </div>
      <h3>File retention</h3>
      <p>
        Files, task history and search passages expire after {a.me?.retention}{" "}
        hours or when their original inputs expire. The server checks for
        expired files every minute. Deleting an input clears its search index
        and related task records. Delete independent output copies separately in
        My Files.
      </p>
      <h3>AI & search</h3>
      <p>
        Uploads go to this Morphly server. Local tools use its installed
        converters and{" "}
        {a.me?.embedding === "local" ? "a local word index" : a.me?.embedding}.{" "}
        {a.me?.provider
          ? "When enabled, " +
            a.me.provider +
            " receives your request, recent relevant messages and selected text. A full-document task can send all text in parts."
          : "Generative AI is off. Configure GEMINI_API_KEY or OLLAMA_URL on the server to enable it."}
      </p>
      <p>
        OCR is {a.me?.ocr ? "available" : "unavailable"}. Verify numbers,
        handwriting and low-resolution scans against the original.
      </p>
      {a.me?.email ? (
        <button
          className="secondary"
          onClick={async () => {
            await api("logout", "POST");
            sessionStorage.clear();
            location.assign("/");
          }}
        >
          <LogOut size={16} />
          Sign out
        </button>
      ) : (
        <button className="secondary" onClick={() => a.setModal("register")}>
          Create an account
        </button>
      )}
      <button
        className="error"
        onClick={async () => {
          if (
            confirm(
              "Permanently delete this workspace, account and every file?",
            )
          ) {
            await api("account", "DELETE");
            sessionStorage.clear();
            location.assign("/");
          }
        }}
      >
        Delete {a.me?.email ? "account" : "guest workspace"}
      </button>
    </div>
  );
}
function FileList({ all = false }: { all?: boolean }) {
  const a = useApp();
  const [query, search] = useState("");
  const data = a.files.filter((f) =>
    f.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="stack">
      <div className="between">
        <h3>{all ? "All files" : "Recent files"}</h3>
        {all ? (
          <button className="link" onClick={() => a.input.current?.click()}>
            Upload files
          </button>
        ) : (
          <button className="link" onClick={() => a.go("My Files")}>
            View all
          </button>
        )}
      </div>
      {all && (
        <input
          placeholder="Find a file"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      )}
      {!data.length && <p>No matching files yet. Upload a file to start.</p>}
      {all && !!a.selection.length && (
        <button className="primary" onClick={() => a.choose("auto")}>
          Open selection ({a.selection.length})
        </button>
      )}
      {data.slice(0, all ? 200 : 5).map((f) => (
        <div className="row fileitem" key={f.id}>
          {all && (
            <input
              aria-label={"Select " + f.name}
              type="checkbox"
              checked={a.selection.includes(f.id)}
              onChange={(e) =>
                a.select(
                  e.target.checked
                    ? [...a.selection, f.id]
                    : a.selection.filter((id) => id !== f.id),
                )
              }
            />
          )}
          <button className="row grow" onClick={() => a.open(f)}>
            <Paper format={f.ext} mini />
            <span className="ellipsis">{f.name}</span>
          </button>
          <small>{size(f.size)}</small>
          <a className="icon" title="Download" href={link(f.id)}>
            <Download />
          </a>
          <button
            className="icon"
            title="Delete file"
            onClick={async () => {
              if (
                confirm(
                  "Permanently delete " +
                    f.name +
                    " and its associated task history?",
                )
              ) {
                try {
                  await api("files/" + f.id, "DELETE");
                  a.select(a.selection.filter((id) => id !== f.id));
                  await a.refresh();
                } catch (e: any) {
                  a.setNotice(e.message);
                }
              }
            }}
          >
            <Trash2 />
          </button>
        </div>
      ))}
    </div>
  );
}
function Saved() {
  const a = useApp();
  const prefs = a.me?.prefs;
  return (
    <div className="stack">
      <h3>Favourite tools</h3>
      <div className="row chips">
        {catalog
          .filter((t) => prefs?.favourites?.includes(t.id))
          .map((t) => (
            <button key={t.id} onClick={() => launch(a, t)}>
              {t.name}
            </button>
          ))}
      </div>
      <h3>Saved workflows</h3>
      {Object.entries(prefs?.workflows || {}).map(([name, w]) => (
        <div className="between" key={name}>
          <button
            className="link"
            onClick={() => {
              const { tool, target, prompt, files, ai, password, ...rest } = w;
              a.choose(tool, target);
              a.setPrompt(prompt);
              a.setOptions(rest);
              a.setAI(false);
            }}
          >
            {name}
          </button>
          <button
            className="icon"
            aria-label={"Remove " + name}
            onClick={() => {
              const workflows = { ...prefs?.workflows };
              delete workflows[name];
              void a.prefs({ workflows });
            }}
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <p>
        Use the star to favourite a tool or the bookmark to store settings. Open
        a workflow, select new files and run it. Passwords and AI consent are
        never saved.
      </p>
    </div>
  );
}
export default function Workspace() {
  const a = useApp();
  const [compact, toggle] = useState(false),
    [menu, set] = useState(false),
    [hide, collapse] = useState(false),
    [width, resize] = useState(57);
  const { screen, selected } = a;
  const preset = catalog.find((t) => t.id === a.preset);
  const [current, show] = useState("");
  useEffect(() => {
    if (a.focus) show(a.focus.file);
  }, [a.focus]);
  useEffect(() => {
    set(false);
    collapse(false);
  }, [screen]);
  const file = selected.find((f) => f.id === current) || selected[0];
  const panel = links.find((l) => l[0] === screen)?.[2] !== undefined;
  const recent = Array.from(new Set(a.jobs.map((j) => j.request.tool)))
    .filter((k) => k !== "export")
    .slice(0, 5);
  const list =
    screen === "PDF Tools"
      ? pdfTools
      : screen === "Image Tools"
        ? imageTools
        : recent;
  const pending = a.jobs.filter(isActive);
  return (
    <main
      className={
        "workspace " + (compact ? "compact " : "") + (menu ? "showMenu" : "")
      }
    >
      {menu && <div className="shade" onClick={() => set(false)} />}
      <aside className="sidebar">
        <div className="between">
          <Brand home={() => a.go("Landing")} />
          <button
            className="icon"
            title="Collapse navigation"
            onClick={() => {
              toggle(!compact);
              set(false);
            }}
          >
            <PanelLeftClose />
          </button>
        </div>
        <button
          className="primary"
          onClick={() => {
            a.reset();
            set(false);
          }}
        >
          <Plus size={18} />
          <span>New task</span>
        </button>
        <button
          className="secondary command"
          onClick={() => {
            a.setPalette("");
            a.setModal("palette");
          }}
        >
          <Search size={16} />
          <span>Find tools</span>
          <kbd>Ctrl K</kbd>
        </button>
        <nav>
          {links.map(([key, Icon, tool], i) => (
            <div key={key}>
              {[4, 8].includes(i) && <hr />}
              <button
                title={key}
                className={screen === key ? "current" : ""}
                onClick={() => {
                  set(false);
                  if (key === "Home") a.go("Landing");
                  else if (tool) a.choose(tool, "", key);
                  else a.go(key);
                }}
              >
                <Icon size={17} />
                <span>{key === "Home" ? "Dashboard" : key}</span>
                {key === "Recent Activity" && !!pending.length && (
                  <small>{pending.length}</small>
                )}
              </button>
            </div>
          ))}
        </nav>
        <button
          className="profile row"
          onClick={() => (a.me?.email ? a.go("Settings") : a.setModal("login"))}
        >
          <b>{a.me?.name[0]?.toUpperCase() || "G"}</b>
          <span className="ellipsis">
            {a.me?.name || "Guest"}
            <small>{a.me?.email || "Sign in or register"}</small>
          </span>
        </button>
      </aside>
      <section className="desk">
        <div className="topbar between">
          <div className="row">
            <button
              className="icon hamburger"
              onClick={() => set(true)}
              aria-label="Open navigation"
            >
              <Menu />
            </button>
            <strong>
              {preset?.name || (screen === "Home" ? "Workspace" : screen)}
            </strong>
          </div>
          <div className="row">
            <button className="gameButton" onClick={() => a.setModal("puzzle")}>
              <GameIcon />
              Play cube
            </button>
            <Theme />
            <button
              className="secondary"
              onClick={() => a.input.current?.click()}
            >
              <Plus size={16} />
              Add files
            </button>
          </div>
        </div>
        {panel && file ? (
          <div className="opened">
            <div className="fileTabs row">
              <div className="row grow">
                {selected.map((f) => (
                  <div
                    key={f.id}
                    className={
                      "tab row " + (file.id === f.id ? "activeTab" : "")
                    }
                  >
                    <button onClick={() => show(f.id)}>
                      <span className="ellipsis">{f.name}</span>
                    </button>
                    <button
                      onClick={() =>
                        a.select(a.selection.filter((k) => k !== f.id))
                      }
                      title="Remove from selection"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
              <button
                className="icon"
                title="Toggle assistant"
                onClick={() => collapse(!hide)}
              >
                {hide ? <PanelRightOpen /> : <PanelRightClose />}
              </button>
            </div>
            <div
              className={"split " + (hide ? "hiddenAI" : "")}
              style={{ "--split": width + "%" } as React.CSSProperties}
            >
              <Preview file={file} key={file.id} />
              {!hide && (
                <>
                  <div
                    className="divider"
                    role="separator"
                    aria-label="Resize panels"
                    tabIndex={0}
                    onKeyDown={(e) =>
                      resize(
                        Math.max(
                          35,
                          Math.min(
                            69,
                            width + (e.key === "ArrowRight" ? 2 : -2),
                          ),
                        ),
                      )
                    }
                    onPointerDown={(e) =>
                      e.currentTarget.setPointerCapture(e.pointerId)
                    }
                    onPointerMove={(e) => {
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        const b =
                          e.currentTarget.parentElement!.getBoundingClientRect();
                        resize(
                          Math.min(
                            69,
                            Math.max(
                              35,
                              ((e.clientX - b.left) / b.width) * 100,
                            ),
                          ),
                        );
                      }
                    }}
                  />
                  <section className="assistant">
                    <div className="assistantHead between">
                      <strong className="row">
                        <Sparkles size={18} />
                        Morphly Assistant
                      </strong>
                      <small>{selected.length} selected</small>
                    </div>
                    <Controls />
                  </section>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="scroller">
            <div className="content stack">
              {screen === "Settings" ? (
                <SettingsPane />
              ) : screen === "Favourites" ? (
                <Saved />
              ) : screen === "My Files" ? (
                <FileList all />
              ) : screen === "Recent Activity" ? (
                <>
                  <h2>Recent activity</h2>
                  {!a.jobs.length && <p>Your tasks will appear here.</p>}
                  <History jobs={a.jobs} />
                </>
              ) : (
                <>
                  <div className="welcome">
                    <span className="kicker">YOUR WORKSPACE</span>
                    <h2>
                      {preset
                        ? preset.name
                        : a.tool === "auto"
                          ? "What would you like to do?"
                          : tools[a.tool] +
                            (a.target ? " to " + a.target.toUpperCase() : "")}
                    </h2>
                    <p>
                      {preset
                        ? preset.desc
                        : screen === "Document Comparison"
                          ? "Choose two versions to review changes side by side."
                          : screen === "Batch Processing"
                            ? "Select multiple files to run one job per input."
                            : "Your files. Any format. Just ask."}
                    </p>
                  </div>
                  <UploadBox />
                  {list.length > 0 && (
                    <div>
                      <h3>
                        {["PDF Tools", "Image Tools"].includes(screen)
                          ? screen
                          : "Recently used tools"}
                      </h3>
                      <div className="chips row">
                        {list.map((t) => (
                          <button
                            key={t}
                            onClick={() => a.choose(t, "", screen)}
                          >
                            {tools[t]}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {!!pending.length && <History jobs={pending} />}
                  <FileList />
                </>
              )}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
