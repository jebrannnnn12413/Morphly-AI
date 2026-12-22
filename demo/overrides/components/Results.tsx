import { useState } from "react";
import {
  Check,
  Copy,
  Download,
  Eye,
  LoaderCircle,
  RotateCw,
  ChevronRight,
} from "lucide-react";
import { useApp } from "../lib/App";
import { api, Job, Answer, tools, isActive, link, size } from "../lib/api";
import { Paper } from "./Art";
function ResponseText({ answer: b, job }: { answer: Answer; job: Job }) {
  const a = useApp();
  const [text, set] = useState(b.text),
    [format, choose] = useState("docx");
  const refs = b.refs || [];
  const indices = Array.from(
    new Set(
      [...text.matchAll(/\[(\d+)\]/g)]
        .map((m) => Number(m[1]) - 1)
        .filter((i) => refs[i]),
    ),
  );
  const sources = indices.length ? indices : refs.map((_, i) => i);
  return (
    <div className="answer stack">
      <span className="kicker">{b.mode}</span>
      {b.editable ? (
        <textarea rows={8} value={text} onChange={(e) => set(e.target.value)} />
      ) : (
        <div className="answerText">
          {text.split(/(\[\d+\])/g).map((s, i) => {
            const n = Number(s.slice(1, -1)) - 1;
            return /^\[\d+\]$/.test(s) && refs[n] ? (
              <button
                className="citation"
                key={i}
                title={refs[n].quote}
                onClick={() => a.cite(refs[n])}
              >
                {s}
              </button>
            ) : (
              s
            );
          })}
        </div>
      )}
      {!!sources.length && (
        <details>
          <summary>Sources · {sources.length}</summary>
          {sources.map((i) => (
            <button className="ref" key={i} onClick={() => a.cite(refs[i])}>
              [{i + 1}] {refs[i].name} · {refs[i].page}
              <span>{refs[i].quote}</span>
            </button>
          ))}
        </details>
      )}
      {b.changes?.map((c, i) => (
        <div className="change" key={i}>
          <strong>
            {c.kind}
            {c.numbers ? " · Numbers changed" : ""}
          </strong>
          <div>
            <p>
              Line {c.line}
              <br />
              {c.before || "—"}
            </p>
            <p>
              Line {c.other}
              <br />
              {c.after || "—"}
            </p>
          </div>
        </div>
      ))}
      <div className="row export">
        <button
          className="icon"
          title="Copy text"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              a.setNotice("Copied");
            } catch {
              a.setNotice("Select the text to copy manually.");
            }
          }}
        >
          <Copy />
        </button>
        <select
          value={format}
          aria-label="Export format"
          onChange={(e) => choose(e.target.value)}
        >
          {["docx", "txt", "pdf", "md"].map((f) => (
            <option key={f} value={f}>
              {f.toUpperCase()}
            </option>
          ))}
        </select>
        <button
          className="secondary"
          onClick={() =>
            a.submit(
              { tool: "export", text, target: format, prompt: "", ai: false },
              job.request.files,
            )
          }
        >
          Export
        </button>
      </div>
    </div>
  );
}
export function JobCard({ job: j }: { job: Job }) {
  const a = useApp();
  const total = a.files
    .filter((f) => j.request.files.includes(f.id))
    .reduce((n, f) => n + f.size, 0);
  const outputs = j.result.outputs || [];
  const active = isActive(j);
  return (
    <div className="job stack">
      <div className="between">
        <strong>{j.request.prompt || tools[j.request.tool]}</strong>
        <span className={"state " + j.state}>
          {active ? (
            <LoaderCircle size={13} className="spin" />
          ) : j.state === "completed" ? (
            <Check size={13} />
          ) : null}
          {j.state}
        </span>
      </div>
      {j.steps.length > 0 && (
        <details>
          <summary>
            {j.steps.at(-1)} · {j.steps.length} steps
          </summary>
          {j.steps.map((s, i) => (
            <div key={i} className="row small">
              <ChevronRight size={13} />
              {s}
            </div>
          ))}
        </details>
      )}
      {active && (
        <div className="between">
          <button className="link" onClick={() => a.setModal("puzzle")}>
            Play cube while you wait
          </button>
          <button
            className="link"
            onClick={async () => {
              await api("jobs/" + j.id + "/cancel", "POST");
              await a.refresh();
            }}
          >
            Cancel
          </button>
        </div>
      )}
      {j.error && <p className="error">{j.error}</p>}
      {["failed", "cancelled"].includes(j.state) && (
        <button
          className="secondary"
          onClick={() => {
            if (["unlock", "protect"].includes(j.request.tool)) {
              a.select(j.request.files);
              a.choose(j.request.tool);
              a.setNotice("Enter the password again.");
            } else
              void a.submit({ ...j.request, password: "" }, j.request.files);
          }}
        >
          <RotateCw size={15} />
          Retry
        </button>
      )}
      {j.result.answers?.map((b, i) => (
        <ResponseText key={i} answer={b} job={j} />
      ))}
      {outputs.map((f) => (
        <div className="output row" key={f.id}>
          <Paper format={f.ext} mini />
          <div className="grow">
            <strong>{f.name}</strong>
            <small>
              {f.ext.toUpperCase()} · {size(f.size)}
              {total > 0 && outputs.length === 1
                ? " · " +
                  Math.abs(100 - (100 * f.size) / total).toFixed(1) +
                  "% " +
                  (f.size > total ? "larger" : "smaller")
                : ""}
            </small>
          </div>
          {f.ext !== "zip" && (
            <button
              className="icon"
              title="Preview result"
              onClick={() => a.open(f)}
            >
              <Eye />
            </button>
          )}
          <a
            className="icon"
            title="Download result"
            aria-label={"Download " + f.name}
            download={f.name}
            href={link(f.id)}
          >
            <Download />
          </a>
        </div>
      ))}
      {outputs.length > 0 && (
        <button className="link" onClick={a.reset}>
          Convert another file
        </button>
      )}
    </div>
  );
}
export function History({ jobs }: { jobs: Job[] }) {
  const a = useApp();
  const selected = a.selection;
  const related = jobs.filter(
    (j) =>
      !selected.length || j.request.files.some((id) => selected.includes(id)),
  );
  const ids = related
    .flatMap((j) => j.result.outputs || [])
    .filter((f) => f.ext !== "zip")
    .map((f) => f.id);
  return (
    <div className="stack history">
      {(jobs.length > 1 || ids.length > 1) && (
        <div className="between small">
          <span>
            {jobs.filter((j) => j.state === "completed").length} completed ·{" "}
            {jobs.filter((j) => j.state === "failed").length} failed ·{" "}
            {jobs.filter(isActive).length} active
          </span>
          {ids.length > 1 && ids.length <= 20 && (
            <button
              className="link"
              onClick={async () => {
                const archive = await a.submit(
                  { tool: "archive", prompt: "", target: "", ai: false },
                  ids,
                );
                if (archive) a.go("Recent Activity");
              }}
            >
              Create ZIP
            </button>
          )}
        </div>
      )}
      {jobs.map((j) => (
        <JobCard key={j.id} job={j} />
      ))}
    </div>
  );
}
