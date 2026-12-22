import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Minus,
  Plus,
  PanelLeft,
  Download,
  SlidersHorizontal,
} from "lucide-react";
import { api, Asset, preview, link, images, size } from "../lib/api";
import { useApp } from "../lib/App";
import { Paper } from "./Art";
function Picture({
  path,
  ...props
}: React.ImgHTMLAttributes<HTMLImageElement> & { path: string }) {
  const { data, error } = useQuery({
    queryKey: ["picture", path],
    queryFn: () => api<string>(path.slice(5)),
    retry: false,
  });
  if (error) return <p>{error.message}</p>;
  return data ? <img {...props} src={data} /> : <small>Rendering…</small>;
}
export default function Preview({ file }: { file: Asset }) {
  const a = useApp();
  const [page, change] = useState(1),
    [zoom, setZoom] = useState(100),
    [query, search] = useState(""),
    [term, setTerm] = useState(""),
    [thumbs, show] = useState(true),
    [raw, showRaw] = useState(false),
    [chosen, setChosen] = useState("");
  const pdf = file.ext === "pdf",
    picture = pdf || images.includes(file.ext);
  useEffect(() => {
    if (a.focus?.file === file.id) {
      change(a.focus.page);
      const quote = a.focus.quote.split("\n")[0].slice(0, 140);
      setTerm(quote);
      search(quote);
      showRaw(!pdf);
    }
  }, [a.focus, file.id]);
  const url = preview(file.id, page) + "&search=" + encodeURIComponent(term);
  const { data, error } = useQuery({
    queryKey: ["preview", url],
    queryFn: () =>
      api<{ text: string; count: number; matches: number[] }>(url.slice(5)),
    retry: false,
  });
  const count = data?.count || 1;
  const order: number[] =
    a.options.pages && a.tool === "reorder"
      ? a.options.pages.split(",").map(Number)
      : Array.from({ length: count }, (_, i) => i + 1);
  function move(i: number, d: number) {
    const list = [...order];
    list.splice(d, 0, list.splice(i, 1)[0]);
    a.setOptions({ ...a.options, pages: list.join(",") });
  }
  const text = data?.text || "";
  const idx = term ? text.toLowerCase().indexOf(term.toLowerCase()) : -1;
  return (
    <section className="preview">
      <div className="filetitle row">
        <Paper format={file.ext} mini />
        <div className="grow">
          <strong>{file.name}</strong>
          <small>
            {size(file.size)} · {file.ext.toUpperCase()}
          </small>
        </div>
        {picture && (
          <button
            className="studioLink"
            aria-label={pdf ? "Edit in PDF Studio" : "Edit in Image Studio"}
            onClick={async () => {
              try {
                const r = await fetch(link(file.id));
                if (!r.ok) throw Error();
                const b = await r.blob();
                a.studioFile.current = new File([b], file.name, {
                  type: b.type,
                });
                a.go("Landing");
                location.hash = pdf ? "pdfstudio" : "imagestudio";
              } catch {
                a.setNotice(
                  "Unable to open this file. Try adding it to the studio again.",
                );
              }
            }}
          >
            <SlidersHorizontal size={15} />
            {pdf ? "PDF Studio" : "Image Studio"}
          </button>
        )}
        <a
          className="icon"
          aria-label="Download original"
          download={file.name}
          href={link(file.id)}
        >
          <Download />
        </a>
      </div>
      <div className="viewerbar between">
        <div className="row">
          {pdf && (
            <button
              className="icon"
              onClick={() => show(!thumbs)}
              title="Page thumbnails"
            >
              <PanelLeft />
            </button>
          )}
          <button
            className="icon"
            disabled={page <= 1}
            onClick={() => change(page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft />
          </button>
          <span>
            {page} / {count}
          </span>
          <button
            className="icon"
            disabled={page >= count}
            onClick={() => change(page + 1)}
            aria-label="Next page"
          >
            <ChevronRight />
          </button>
        </div>
        <div className="row">
          <button
            className="icon"
            onClick={() => setZoom(Math.max(50, zoom - 15))}
            aria-label="Zoom out"
          >
            <Minus />
          </button>
          {zoom}%
          <button
            className="icon"
            onClick={() => setZoom(Math.min(250, zoom + 15))}
            aria-label="Zoom in"
          >
            <Plus />
          </button>
        </div>
        {pdf && (
          <button className="link" onClick={() => showRaw(!raw)}>
            {raw ? "Page" : "Text"}
          </button>
        )}
      </div>
      {!images.includes(file.ext) && (
        <form
          className="find row"
          onSubmit={async (e) => {
            e.preventDefault();
            setTerm(query);
            try {
              const match = await api<{ matches: number[] }>(
                "files/" +
                  file.id +
                  "/preview?search=" +
                  encodeURIComponent(query),
              );
              if (match.matches.length)
                change(match.matches.find((n) => n > page) || match.matches[0]);
              else if (query) a.setNotice("No matches found.");
            } catch (e: any) {
              a.setNotice(e.message);
            }
          }}
        >
          <Search size={15} />
          <input
            aria-label="Search document"
            placeholder="Find in document"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              if (!e.target.value) setTerm("");
            }}
          />
          {term && (
            <small>
              {data?.matches.length || 0}{" "}
              {data?.matches.length === 1 ? "match" : "matches"}
            </small>
          )}
          <button className="link">Find</button>
        </form>
      )}
      <div className="canvas">
        {pdf && data && (thumbs || a.tool === "reorder") && (
          <aside className="thumbs">
            {order.map((n, i) => (
              <div
                key={i}
                draggable={a.tool === "reorder"}
                onDragStart={(e) =>
                  e.dataTransfer.setData("text/plain", String(i))
                }
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  if (a.tool === "reorder")
                    move(Number(e.dataTransfer.getData("text/plain")), i);
                }}
              >
                <button
                  className={page === n ? "current" : ""}
                  onClick={() => change(n)}
                >
                  <Picture
                    loading="lazy"
                    path={preview(file.id, n) + "&picture=true&thumb=true"}
                    alt={"Page " + n}
                  />
                  {n}
                </button>
                {a.tool === "reorder" && i > 0 && (
                  <button onClick={() => move(i, i - 1)}>Move up</button>
                )}
              </div>
            ))}
          </aside>
        )}
        <div className="stage" key={page}>
          {error ? (
            <p>{error.message}</p>
          ) : !data ? (
            <p>Opening file…</p>
          ) : picture && !raw ? (
            <Picture
              alt={file.name}
              className="paper"
              style={{ width: zoom + "%" }}
              path={url + "&picture=true"}
            />
          ) : (
            <article
              style={{ fontSize: (zoom / 100) * 15 }}
              className="paper"
              onMouseUp={() =>
                setChosen(
                  window.getSelection()?.toString().trim().slice(0, 2000) || "",
                )
              }
            >
              {idx >= 0 ? (
                <>
                  {text.slice(0, idx)}
                  <mark>{text.slice(idx, idx + term.length)}</mark>
                  {text.slice(idx + term.length)}
                </>
              ) : (
                text ||
                "This page has no selectable text. Try a PDF with selectable text."
              )}
            </article>
          )}
        </div>
      </div>
      {chosen && (
        <div className="between selection">
          <span className="ellipsis">{chosen}</span>
          {["Find"].map((t) => (
            <button
              key={t}
              className="link"
              onClick={() => {
                a.choose("chat");
                a.setPrompt(t + " this selection: " + chosen);
                setChosen("");
              }}
            >
              {t}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
