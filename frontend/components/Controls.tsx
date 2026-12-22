import { Star, Bookmark, Sparkles, Play } from "lucide-react";
import { useApp } from "../lib/App";
import { useState } from "react";
import { aiTools, tools, imageTools, pdfTools, images, Task } from "../lib/api";
import { History } from "./Results";
export function Controls() {
  const a = useApp();
  const { tool, options: o, selected, me } = a;
  const f = selected[0],
    img = images.includes(f.ext),
    pdf = f.ext === "pdf",
    table = ["csv", "xlsx", "json"].includes(f.ext);
  const [saving, setSaving] = useState(false),
    [name, setName] = useState(""),
    [batch, setBatch] = useState(false);
  const choices = Array.from(
    new Set([
      "auto",
      "convert",
      ...aiTools,
      ...(pdf ? pdfTools : img ? imageTools : []),
      ...(table ? ["analyze", "chart"] : []),
      "merge",
      "ocr",
      "archive",
    ]),
  );
  if (!choices.includes(tool)) choices.push(tool);
  const formats = me?.targets[f.ext] || [];
  const showTarget =
    tool === "convert" ||
    (img &&
      imageTools.includes(tool) &&
      !["merge", "ocr", "searchable"].includes(tool));
  const target =
    (formats.includes(a.target) ? a.target : "") ||
    (tool === "convert"
      ? formats.find((s) => s !== f.ext) || ""
      : tool === "background" || f.ext === "svg"
        ? "png"
        : f.ext);
  const ai = aiTools.includes(tool);
  const favId = a.preset || tool;
  const fav = me?.prefs.favourites || [];
  const multi = selected.length > 1;
  const perFile =
    multi &&
    (batch || a.screen === "Batch Processing") &&
    !["merge", "archive", "compare"].includes(tool);
  const set = (k: string, v: any) => a.setOptions({ ...o, [k]: v });
  const input = (
    key: string,
    label: string,
    placeholder = "",
    type = "text",
    value: any = "",
  ) => (
    <label>
      {label}
      <input
        type={type}
        min={type === "range" ? 10 : undefined}
        placeholder={placeholder}
        autoComplete="off"
        value={o[key] ?? value}
        onChange={(e) =>
          set(
            key,
            type === "number" || type === "range"
              ? Number(e.target.value)
              : e.target.value,
          )
        }
      />
    </label>
  );
  const select = (
    key: string,
    label: string,
    values: string[],
    def = values[0],
  ) => (
    <label>
      {label}
      <select
        value={o[key] ?? def}
        onChange={(e) =>
          set(key, key === "angle" ? Number(e.target.value) : e.target.value)
        }
      >
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
  const { custom, ...clean } = o;
  if (custom && o.length === "Custom") clean.length = custom;
  const request = {
    tool,
    target: showTarget ? target : "",
    prompt: a.prompt,
    ai: ai && a.ai,
    ...clean,
  };
  async function run() {
    if (["auto", "chat"].includes(tool) && !a.prompt.trim()) {
      a.setNotice("Enter a question or describe what you need.");
      return;
    }
    if (tool === "compare" && a.selection.length !== 2) {
      a.setNotice("Add two files to compare them.");
      return;
    }
    if (tool === "translate" && !a.ai) {
      a.setNotice(
        me?.provider
          ? "Enable " + me.provider + " to generate content."
          : "Set up Gemini or Ollama on the server for generated content.",
      );
      return;
    }

    if (perFile) {
      for (const id of a.selection) await a.submit(request, [id]);
    } else await a.submit(request);
  }
  const currentJobs = a.jobs.filter(
    (j) =>
      j.request.files.some((id) => a.selection.includes(id)) ||
      j.result.outputs?.some((f) => a.selection.includes(f.id)),
  );
  const suggested = img
    ? ["resize", "compress", "ocr", "background"]
    : table
      ? ["analyze", "chart", "convert"]
      : /resume|cv\b/i.test(f.name)
        ? ["Extract my skills", "Suggest resume improvements", "convert"]
        : /research|paper|thesis/i.test(f.name)
          ? [
              "summary",
              "Extract the methodology",
              "Explain the findings",
              "slides",
            ]
          : /lecture|class|notes/i.test(f.name)
            ? ["flashcards", "notes", "quiz"]
            : ["summary", "convert", "slides", ...(pdf ? ["split"] : [])];
  return (
    <div className="assistantContent stack">
      <div className="row toolsPicker">
        <select
          aria-label="Current tool"
          value={tool}
          onChange={(e) => a.choose(e.target.value, "", a.screen)}
        >
          {choices.map((k) => (
            <option key={k} value={k}>
              {tools[k]}
            </option>
          ))}
        </select>
        <button
          className="icon"
          aria-label="Favourite tool"
          onClick={() =>
            a.prefs({
              favourites: fav.includes(favId)
                ? fav.filter((v) => v !== favId)
                : [...fav, favId],
            })
          }
        >
          <Star fill={fav.includes(favId) ? "currentColor" : "none"} />
        </button>
        <button
          className="icon"
          aria-label="Save workflow"
          title="Save workflow"
          onClick={() => setSaving(!saving)}
        >
          <Bookmark />
        </button>
      </div>
      {tool === "auto" && (
        <div className="chips row">
          {suggested.map((k) => (
            <button
              key={k}
              onClick={() => {
                a.choose(tools[k] ? k : "chat");
                if (!tools[k]) a.setPrompt(k);
              }}
            >
              {tools[k] || k}
            </button>
          ))}
        </div>
      )}
      {showTarget && (
        <label>
          Output format
          <select
            aria-label="Output format"
            value={target}
            onChange={(e) => a.setTarget(e.target.value)}
          >
            {formats
              .filter((t) => tool === "convert" || images.includes(t))
              .map((t) => (
                <option value={t} key={t}>
                  {t.toUpperCase()}
                </option>
              ))}
          </select>
        </label>
      )}
      {pdf && tool === "convert" && target === "docx" && (
        <p className="small">
          Editable text with page breaks. Complex layouts and images are
          omitted.
        </p>
      )}
      {pdf && tool === "convert" && target === "pptx" && (
        <p className="small">
          Each PDF page becomes a slide image. For editable slides, choose
          Create presentation.
        </p>
      )}
      {img && ["resize", "crop", "convert"].includes(tool) && (
        <div className="fields">
          {input("width", "Width · px", "Auto", "number")}
          {input("height", "Height · px", "Auto", "number")}
          {tool === "crop" && (
            <>
              {input("left", "Left · px", "0", "number")}
              {input("top", "Top · px", "0", "number")}
            </>
          )}
        </div>
      )}
      {(img || pdf) &&
        ["compress", "convert", "resize", "crop"].includes(tool) && (
          <div className="fields">
            {(img ||
              tool === "compress" ||
              ["jpeg", "jpg", "webp"].includes(target)) &&
              input(
                "quality",
                "Quality · " + (o.quality ?? 82) + "%",
                "",
                "range",
                82,
              )}
            {(pdf || target === "pdf") &&
              input("dpi", "Resolution · DPI", "144", "number")}
          </div>
        )}
      {pdf &&
        [
          "delete_pages",
          "rotate",
          "watermark",
          "number",
          "extract_pages",
          "reorder",
          "split",
          "images",
          ...(images.includes(target) || ["pptx", "txt"].includes(target)
            ? ["convert"]
            : []),
        ].includes(tool) &&
        input(
          "pages",
          tool === "reorder"
            ? "Drag thumbnails or enter all page numbers"
            : "Page selection",
          "1,3-5",
        )}
      {tool === "rotate" &&
        select("angle", "Clockwise degrees", ["90", "180", "270"])}
      {tool === "watermark" && input("label", "Watermark text", "Draft")}
      {["unlock", "protect"].includes(tool) &&
        input("password", "PDF password", "", "password")}
      {tool === "translate" && input("language", "Translate to", "Hindi")}
      {["slides", "quiz", "flashcards"].includes(tool) &&
        input(
          "count",
          "Number of " + (tool === "quiz" ? "questions" : tool),
          "8",
          "number",
          8,
        )}
      {tool === "slides" && (
        <>
          {input("audience", "Audience", "Students")}
          <div className="fields">
            {select("theme", "Theme", ["Indigo", "Forest", "Onyx"])}
            {select(
              "density",
              "Density",
              ["Light", "Balanced", "Dense"],
              "Balanced",
            )}
          </div>
          <label className="row">
            <input
              type="checkbox"
              checked={o.notes ?? true}
              onChange={(e) => set("notes", e.target.checked)}
            />
            Speaker notes
          </label>
        </>
      )}
      {tool === "summary" && (
        <>
          {select(
            "length",
            "Length",
            ["Short", "Medium", "Detailed", "Custom"],
            "Medium",
          )}
          {o.length === "Custom" &&
            input("custom", "Custom length", "e.g. 12 sentences")}
        </>
      )}
      {ai &&
        tool !== "auto" &&
        select("style", "Explanation style", [
          "Student",
          "Beginner",
          "Professional",
          "Technical",
          "Academic",
        ])}
      {ai && (
        <div className="local small">
          {me?.provider ? (
            <>
              <label className="row">
                <input
                  type="checkbox"
                  checked={a.ai}
                  onChange={(e) => {
                    if (me.requireLogin && !me.email) a.setModal("login");
                    else a.setAI(e.target.checked);
                  }}
                />
                Use {me.provider}
              </label>
              {a.ai
                ? "Sends requests and relevant text to " +
                  me.provider +
                  ". Summaries may include all sections."
                : "Local commands, search, extractive slides and summaries."}
            </>
          ) : (
            "Local mode · Search, summaries and file commands work here. Slides and study exercises use source sentences. Configure Gemini or Ollama for generative AI."
          )}
        </div>
      )}
      {[
        "auto",
        "chat",
        "quiz",
        "slides",
        "notes",
        "summary",
        "translate",
        "flashcards",
      ].includes(tool) && (
        <div className="composer">
          <textarea
            aria-label="Ask Morphly"
            rows={3}
            placeholder={
              tool === "auto"
                ? "Ask a question or describe a file task…"
                : "Add a question or instructions…"
            }
            value={a.prompt}
            onChange={(e) => a.setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void run();
              }
            }}
          />
        </div>
      )}
      {multi &&
        !["merge", "archive", "compare"].includes(tool) &&
        a.screen !== "Batch Processing" && (
          <label className="row">
            <input
              type="checkbox"
              checked={batch}
              onChange={(e) => setBatch(e.target.checked)}
            />
            Process each file separately
          </label>
        )}
      {saving && (
        <div className="row">
          <input
            placeholder="Workflow name"
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            className="link"
            onClick={async () => {
              if (!name.trim()) return;
              await a.prefs({
                workflows: {
                  ...me?.prefs.workflows,
                  [name]: {
                    ...request,
                    files: ["selection"],
                    password: "",
                    ai: false,
                  } as Task,
                },
              });
              setSaving(false);
            }}
          >
            Save
          </button>
        </div>
      )}
      <button className="primary" onClick={run}>
        {tool === "auto" || tool === "chat" ? (
          <>
            <Sparkles size={16} />
            Send request
          </>
        ) : (
          <>
            <Play size={15} />
            {perFile ? "Run batch" : tools[tool]}
          </>
        )}
      </button>
      <History jobs={currentJobs} />
    </div>
  );
}
