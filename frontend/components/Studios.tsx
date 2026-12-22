import { useEffect, useRef, useState } from "react";
import {
  Copy,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Plus,
  Download,
  RotateCw,
  Trash2,
  Undo2,
  Redo2,
  ShieldCheck,
  Upload,
  X,
  CirclePlay,
  SlidersHorizontal,
} from "lucide-react";
import { useDropzone } from "react-dropzone";
import { size } from "../lib/api";
import { useApp } from "../lib/App";
import { FolderArt } from "./FolderArt";
import { localOnly } from "../lib/mode";
type Sheet = {
  uid: string;
  page: number;
  file: File;
  angle: number;
  image: string;
};
type Preview = {
  url: string;
  file: File;
  width: number;
  height: number;
  request: string;
};
const base = (name: string) => name.replace(/\.[^.]+$/, "");
async function readPdf(file: File, limit: number) {
  if (!/\.pdf$/i.test(file.name)) throw Error("Please choose a PDF file.");
  const lib = await import("pdfjs-dist");
  lib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const pdf = await lib.getDocument({
    data: await file.arrayBuffer(),
    useSystemFonts: true,
    stopAtErrors: true,
  }).promise;
  try {
    if (pdf.numPages > limit) throw Error("Use up to 100 pages in total.");
    const result: Sheet[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const view = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: 336 / Math.max(view.width, view.height),
      });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      result.push({
        uid: crypto.randomUUID(),
        page: i,
        file,
        angle: 0,
        image: canvas.toDataURL("image/jpeg", 0.87),
      });
      page.cleanup();
    }
    return result;
  } finally {
    await pdf.destroy();
  }
}
async function savePdf(sheets: Sheet[]) {
  const { PDFDocument, degrees } = await import("pdf-lib"),
    out = await PDFDocument.create();
  const files = [...new Set(sheets.map((p) => p.file))];
  const pages = new Map<string, import("pdf-lib").PDFPage>();
  for (const file of files) {
    const doc = await PDFDocument.load(await file.arrayBuffer());
    const refs = sheets.filter((p) => p.file === file);
    const copies = await out.copyPages(
      doc,
      refs.map((p) => p.page - 1),
    );
    copies.forEach((copy, i) => pages.set(refs[i].uid, copy));
  }
  for (const p of sheets) {
    const page = pages.get(p.uid)!;
    page.setRotation(degrees((page.getRotation().angle + p.angle) % 360));
    out.addPage(page);
  }
  return new File(
    [(await out.save()) as BlobPart],
    (files.length === 1 ? base(files[0].name) : "Combined") + "-edited.pdf",
    { type: "application/pdf" },
  );
}
function download(f: File) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(f);
  a.download = f.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function canvasBlob(canvas: HTMLCanvasElement, type: string, quality = 1) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) =>
        b && b.type === type
          ? resolve(b)
          : reject(Error("Choose another format or smaller dimensions.")),
      type,
      quality,
    ),
  );
}
async function sampleImage() {
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d")!;
  canvas.width = 1600;
  canvas.height = 1000;
  const sky = ctx.createLinearGradient(0, 0, 0, 650);
  sky.addColorStop(0, "#568ece");
  sky.addColorStop(0.55, "#bde5ef");
  sky.addColorStop(1, "#ffe5b4");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1600, 1000);
  ctx.fillStyle = "#ffedae";
  ctx.beginPath();
  ctx.arc(1030, 310, 136, 0, 2 * Math.PI);
  ctx.fill();
  let seed = 597;
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const colors = [
    "#b8b6d6",
    "#8b93c2",
    "#666fa1",
    "#4c6082",
    "#344a68",
    "#22384c",
    "#122739",
  ];
  for (let k = 0; k < 7; k++) {
    const ridge = (x: number) =>
      410 +
      85 * k +
      Math.sin(x / 235 + k * 2) * 85 +
      Math.cos(x / 100 + k) * 40 +
      Math.sin(x / 31 + k) * 6;
    ctx.fillStyle = colors[k];
    ctx.beginPath();
    ctx.moveTo(0, 1000);
    for (let x = 0; x <= 1600; x += 3) ctx.lineTo(x, ridge(x) + noise() * 7);
    ctx.lineTo(1600, 1000);
    ctx.fill();
    if (k > 1)
      for (let i = 0; i < 320; i++) {
        const x = noise() * 1600,
          y = ridge(x) + 19 + noise() * 24,
          h = (0.4 + noise()) * k * k * 4;
        for (let j = 0; j < 5; j++) {
          const w = h * (0.05 + 0.024 * j);
          ctx.beginPath();
          ctx.moveTo(x, y - h + j * h * 0.16);
          ctx.lineTo(x - w, y - h * 0.62 + j * h * 0.16);
          ctx.lineTo(x + w, y - h * 0.62 + j * h * 0.16);
          ctx.fill();
        }
      }
  }
  const pixels = ctx.getImageData(0, 0, 1600, 1000);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (noise() - 0.5) * 17;
    for (let k = 0; k < 3; k++) pixels.data[i + k] += grain;
  }
  ctx.putImageData(pixels, 0, 0);
  return new File([await canvasBlob(canvas, "image/png")], "Blue-ridge.png", {
    type: "image/png",
  });
}
export default function Studios({ pdf }: { pdf: boolean }) {
  const a = useApp();
  const [pages, set] = useState<Sheet[]>([]),
    [back, undo] = useState<Sheet[][]>([]),
    [forward, redo] = useState<Sheet[][]>([]);
  const [picture, open] = useState<File | null>(null),
    [busy, work] = useState(""),
    [error, warn] = useState("");
  const [grab, drag] = useState(-1),
    [over, hover] = useState(-1);
  const loaded = pdf ? !!pages.length : !!picture;
  function edit(next: Sheet[]) {
    if (next.length > 100) {
      warn("Use up to 100 pages in total.");
      return;
    }
    warn("");
    undo((old) => [...old.slice(-23), pages]);
    redo([]);
    set(next);
  }
  function move(i: number, j: number) {
    if (i < 0 || j < 0 || j >= pages.length || i === j) return;
    const next = [...pages];
    const [p] = next.splice(i, 1);
    next.splice(j, 0, p);
    edit(next);
  }
  function history(prev: boolean) {
    const source = prev ? back : forward;
    if (!source.length || busy) return;
    if (prev) {
      undo(source.slice(0, -1));
      redo([...forward, pages]);
    } else {
      redo(source.slice(0, -1));
      undo([...back, pages]);
    }
    set(source[source.length - 1]);
    warn("");
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !pdf ||
        a.modal ||
        (!e.ctrlKey && !e.metaKey) ||
        e.key.toLowerCase() !== "z"
      )
        return;
      e.preventDefault();
      history(!e.shiftKey);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  async function add(list?: File[]) {
    warn("");
    work("Opening…");
    try {
      if (!list) {
        if (pdf) {
          const r = await fetch("/Solar-pilot.pdf");
          if (!r.ok) throw Error("Sample unavailable.");
          list = [
            new File([await r.blob()], "Solar-pilot.pdf", {
              type: "application/pdf",
            }),
          ];
        } else list = [await sampleImage()];
      }
      if (list.some((f) => f.size > 25 * 1024 * 1024))
        throw Error("Choose files under 25 MB each.");
      if (pdf) {
        const next = [...pages];
        for (const f of list) {
          work("Reading " + f.name);
          next.push(...(await readPdf(f, 100 - next.length)));
        }
        if (pages.length) edit(next);
        else {
          set(next);
          undo([]);
          redo([]);
        }
      } else {
        if (!/\.(png|jpg|jpeg|webp)$/i.test(list[0].name))
          throw Error("Choose a PNG, JPEG or WebP image.");
        const bitmap = await createImageBitmap(list[0]);
        const n = bitmap.width * bitmap.height;
        bitmap.close();
        if (n > 32000000) throw Error("Choose an image under 32 megapixels.");
        open(list[0]);
      }
    } catch (e: any) {
      warn(
        e.name === "PasswordException"
          ? "This PDF needs a password. Choose an unlocked PDF."
          : e.message || "The file could not be opened.",
      );
    } finally {
      work("");
    }
  }
  useEffect(() => {
    if (a.studioFile.current) {
      const file = a.studioFile.current;
      a.studioFile.current = null;
      void add([file]);
    }
  }, []);
  const drop = useDropzone({
    multiple: pdf,
    onDrop: (f) => f.length && void add(f),
    onDropRejected: () =>
      warn(pdf ? "Choose a PDF." : "Choose one JPG, PNG or WebP image."),
    disabled: !!busy,
    accept: pdf
      ? { "application/pdf": [".pdf"] }
      : {
          "image/jpeg": [".jpg", ".jpeg"],
          "image/png": [".png"],
          "image/webp": [".webp"],
        },
    noClick: true,
    noKeyboard: true,
  });
  async function output(upload: boolean) {
    work("Creating PDF…");
    warn("");
    try {
      const doc = await savePdf(pages);
      if (upload) await a.upload([doc]);
      else download(doc);
    } catch (e: any) {
      warn(e.message || "Could not export these pages.");
    } finally {
      work("");
    }
  }
  return (
    <section className="studio">
      <div className="studioTitle between">
        <div>
          <h1>{pdf ? "PDF Studio" : "Image Studio"}</h1>
          <p>
            {pdf
              ? "Reorder, rotate, duplicate or remove pages. Add more PDFs to combine them."
              : "Resize an image, adjust compression and compare the result before exporting."}
          </p>
        </div>
        {loaded && (
          <button
            className="paperBtn"
            disabled={!!busy}
            onClick={() => drop.open()}
          >
            <Plus size={17} />
            {pdf ? "Add PDF" : "Change image"}
          </button>
        )}
      </div>
      <div
        {...drop.getRootProps({
          className: "studioPane " + (drop.isDragActive ? "drag" : ""),
        })}
      >
        <input {...drop.getInputProps()} />
        {!loaded && (
          <div className="studioEmpty">
            <FolderArt />
            <h2>{pdf ? "Drop PDFs here" : "Drop an image here"}</h2>
            <p>
              {pdf ? "Up to 100 pages" : "PNG, JPEG or WebP"} · 25 MB per file
            </p>
            <div className="row">
              <button
                className="yellowBtn"
                onClick={() => drop.open()}
                disabled={!!busy}
              >
                <Upload size={16} />
                {pdf ? "Choose PDFs" : "Choose image"}
              </button>
              <button
                className="paperBtn"
                disabled={!!busy}
                onClick={() => void add()}
              >
                <CirclePlay size={17} />
                Try sample
              </button>
            </div>
          </div>
        )}
        {loaded && pdf && (
          <>
            <div className="studioBar between">
              <div className="row">
                <strong>
                  {pages.length} {pages.length === 1 ? "page" : "pages"}
                </strong>
                <button
                  className="icon"
                  aria-label="Undo"
                  disabled={!back.length || !!busy}
                  onClick={() => history(true)}
                >
                  <Undo2 />
                </button>
                <button
                  className="icon"
                  aria-label="Redo"
                  disabled={!forward.length || !!busy}
                  onClick={() => history(false)}
                >
                  <Redo2 />
                </button>
              </div>
              <div className="row">
                <button
                  className="paperBtn"
                  disabled={!!busy}
                  onClick={() => void output(true)}
                >
                  {localOnly ? "Open in workspace" : "Upload to workspace"}
                </button>
                <button
                  className="yellowBtn"
                  onClick={() => void output(false)}
                  disabled={!!busy}
                >
                  <Download size={17} />
                  Download PDF
                </button>
              </div>
            </div>
            <p className="studioTip">
              Drag pages or use the controls under each thumbnail to change
              their order.
            </p>
            <div className="pagesGrid">
              {pages.map((p, i) => (
                <article
                  key={p.uid}
                  className={"sheetCard " + (over === i ? "over" : "")}
                  draggable={!busy}
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", String(i));
                    drag(i);
                  }}
                  onDragEnd={() => {
                    drag(-1);
                    hover(-1);
                  }}
                  onDragOver={(e) => {
                    if (grab >= 0) {
                      e.preventDefault();
                      e.stopPropagation();
                      hover(i);
                    }
                  }}
                  onDrop={(e) => {
                    if (grab >= 0) {
                      e.preventDefault();
                      e.stopPropagation();
                      move(grab, i);
                      drag(-1);
                      hover(-1);
                    }
                  }}
                >
                  <b>
                    <GripVertical size={16} />
                    {i + 1}
                    <small>{p.angle}°</small>
                  </b>
                  <div className="sheetThumb">
                    <img
                      draggable={false}
                      src={p.image}
                      alt={"Page " + (i + 1) + " from " + p.file.name}
                      style={{ transform: "rotate(" + p.angle + "deg)" }}
                    />
                  </div>
                  <small className="ellipsis" title={p.file.name}>
                    {p.page} · {p.file.name}
                  </small>
                  <div className="row">
                    {[
                      [ChevronLeft, "Move left", () => move(i, i - 1), i === 0],
                      [
                        ChevronRight,
                        "Move right",
                        () => move(i, i + 1),
                        i === pages.length - 1,
                      ],
                      [
                        RotateCw,
                        "Rotate",
                        () =>
                          edit(
                            pages.map((q, j) =>
                              i === j
                                ? { ...q, angle: (q.angle + 90) % 360 }
                                : q,
                            ),
                          ),
                      ],
                      [
                        Copy,
                        "Duplicate",
                        () =>
                          edit([
                            ...pages.slice(0, i + 1),
                            { ...p, uid: crypto.randomUUID() },
                            ...pages.slice(i + 1),
                          ]),
                        pages.length >= 100,
                      ],
                      [
                        Trash2,
                        "Remove",
                        () => edit(pages.filter((_, j) => i !== j)),
                        pages.length <= 1,
                      ],
                    ].map(([Icon, title, act, disabled]: any) => (
                      <button
                        className="icon"
                        key={title}
                        title={title}
                        aria-label={title + " page " + (i + 1)}
                        onClick={act}
                        disabled={disabled || !!busy}
                      >
                        <Icon />
                      </button>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
        {picture && (
          <ImageEditor
            key={picture.name + picture.lastModified + picture.size}
            file={picture}
          />
        )}
      </div>
      {busy && (
        <p className="studioNote" role="status">
          {busy}
        </p>
      )}
      {error && (
        <p className="error studioNote" role="alert">
          {error}
        </p>
      )}
      <div className="studioNote between">
        <span>
          <ShieldCheck size={17} />
          Edits stay on this page. Download a copy before leaving.
        </span>
        {loaded && (
          <button
            disabled={!!busy}
            onClick={() => {
              set([]);
              open(null);
              warn("");
              undo([]);
              redo([]);
            }}
          >
            <X size={16} />
            Clear
          </button>
        )}
      </div>
    </section>
  );
}
function ImageEditor({ file }: { file: File }) {
  const a = useApp();
  const [beforeUrl, source] = useState(""),
    [result, put] = useState<Preview | null>(null),
    [error, warn] = useState("");
  const [original, measure] = useState([0, 0]),
    [width, resize] = useState(""),
    [format, convert] = useState("webp"),
    [quality, adjust] = useState(78),
    [split, slide] = useState(48);
  const img = useRef<HTMLImageElement>(null);
  const goal = Number(width),
    height = Math.max(1, Math.round((goal * original[1]) / (original[0] || 1))),
    request = [quality, width, format].join("|");
  const valid =
    Number.isInteger(goal) &&
    goal >= 1 &&
    goal <= 8192 &&
    height <= 8192 &&
    goal * height <= 24000000;
  useEffect(() => {
    const url = URL.createObjectURL(file);
    source(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => {
    if (!valid || !original[0]) return;
    let stop = false;
    const timer = setTimeout(async () => {
      try {
        const c = document.createElement("canvas");
        c.width = goal;
        c.height = height;
        const ctx = c.getContext("2d")!;
        if (format === "jpeg") {
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, c.width, c.height);
        }
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img.current!, 0, 0, c.width, c.height);
        const b = await canvasBlob(c, "image/" + format, quality / 100);
        if (stop) return;
        const output = new File(
          [b],
          base(file.name) +
            "-" +
            goal +
            "w." +
            (format === "jpeg" ? "jpg" : format),
          { type: b.type },
        );
        put({
          url: URL.createObjectURL(output),
          file: output,
          width: goal,
          height,
          request,
        });
        warn("");
      } catch (e: any) {
        if (!stop) warn(e.message);
      }
    }, 180);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [request, file, valid, original]);
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url);
    },
    [result],
  );
  const done = result && result.request === request && valid && !error,
    ratio = result ? (1 - result.file.size / file.size) * 100 : 0;
  return (
    <div className="imageEdit">
      <div>
        <div
          className="comparator"
          style={{ "--split": split + "%" } as React.CSSProperties}
        >
          <img
            alt="Original"
            src={beforeUrl || undefined}
            ref={img}
            onLoad={(e) => {
              const im = e.currentTarget;
              measure([im.naturalWidth, im.naturalHeight]);
              resize(
                String(
                  Math.max(
                    1,
                    Math.floor(
                      im.naturalWidth *
                        Math.min(
                          1,
                          8192 / Math.max(im.naturalWidth, im.naturalHeight),
                          Math.sqrt(
                            24000000 / (im.naturalWidth * im.naturalHeight),
                          ),
                        ),
                    ),
                  ),
                ),
              );
            }}
          />
          {result && (
            <img
              src={result.url}
              alt="After compression"
              className="afterPhoto"
            />
          )}
          <b>Before</b>
          <b>After</b>
          <div className="splitLine">
            <i>
              <ChevronLeft size={15} />
              <ChevronRight size={15} />
            </i>
          </div>
          <input
            type="range"
            aria-label="Compare original and export"
            min="0"
            max="100"
            value={split}
            onChange={(e) => slide(+e.target.value)}
          />
        </div>
        <p className="studioTip">
          Drag the divider to compare. Both previews fit the same frame.
        </p>
        <div className="weight">
          <div>
            Original<strong>{size(file.size)}</strong>
            <small>
              {original[0]} × {original[1]} px
            </small>
          </div>
          <div>
            Export<strong>{done ? size(result.file.size) : "…"}</strong>
            <small>{done ? goal + " × " + height + " px" : "—"}</small>
          </div>
          {done && (
            <b className={ratio < 0 ? "bigger" : ""}>
              {Math.abs(ratio).toFixed(1)}% {ratio >= 0 ? "smaller" : "larger"}
            </b>
          )}
        </div>
      </div>
      <div className="editOptions stack">
        <h3 className="row">
          <SlidersHorizontal size={18} />
          Export settings
        </h3>
        <label>
          Format
          <select value={format} onChange={(e) => convert(e.target.value)}>
            <option value="webp">WebP</option>
            <option value="jpeg">JPEG</option>
            <option value="png">PNG</option>
          </select>
        </label>
        <label>
          Width in pixels
          <input
            type="number"
            min={1}
            max={8192}
            value={width}
            onChange={(e) => resize(e.target.value)}
          />
        </label>
        <div className="sizes">
          {[0.25, 0.5, 1].map((v) => (
            <button
              key={v}
              onClick={() =>
                resize(String(Math.max(1, Math.round(original[0] * v))))
              }
            >
              {v * 100}%
            </button>
          ))}
        </div>
        {format !== "png" ? (
          <label>
            Quality · {quality}%
            <input
              type="range"
              min="5"
              max="100"
              value={quality}
              onChange={(e) => adjust(+e.target.value)}
            />
          </label>
        ) : (
          <p>PNG uses lossless compression.</p>
        )}
        <p>
          {format === "jpeg" ? "Transparent areas become white. " : ""}Aspect
          ratio stays locked. Metadata is removed.
        </p>
        {(!valid || error) && (
          <p role="alert" className="error">
            {error || "Use 1–8192 px on each side, up to 24 megapixels."}
          </p>
        )}
        <button
          className="yellowBtn"
          disabled={!done}
          onClick={() => result && download(result.file)}
        >
          <Download size={17} />
          Download image
        </button>
        <button
          className="paperBtn"
          disabled={!done}
          onClick={() => result && void a.upload([result.file])}
        >
          {localOnly ? "Open in workspace" : "Upload to workspace"}
        </button>
      </div>
    </div>
  );
}
