import {
  urls,
  images,
  type Job,
  type Asset,
  type Answer,
  type Task,
  type Me,
  type Ref,
} from "./api";
type Entry = {
  file: File;
  info: Asset;
  text?: Promise<string[]>;
  doc?: Promise<any>;
};
const entries = new Map<string, Entry>(),
  jobs: Job[] = [];
const textFormats = ["pdf", "docx", "txt", "md"];
const targets: Me["targets"] = {
  pdf: ["docx", "txt", "pptx", "png", "jpg"],
  docx: ["pdf", "txt", "md"],
  pptx: ["pdf", "txt"],
  xlsx: ["pdf", "txt"],
  csv: ["pdf", "txt"],
  txt: ["pdf", "docx", "md"],
  md: ["pdf", "docx", "txt"],
};
for (const ext of images) targets[ext] = ["pdf", "png", "webp", "jpg"];
const me: Me = {
  demo: false,
  requireLogin: false,
  ocr: false,
  name: "Guest",
  prefs: {},
  max: 12 * 1024 * 1024,
  targets,
  retention: 0,
  embedding: "local",
  google: false,
  reset: false,
};
const uid = () => crypto.randomUUID();
const now = () => Date.now() / 1000;
const change = () => window.dispatchEvent(new Event("morph-change"));
const ext = (s: string) => s.split(".").pop()!.toLowerCase();
function register(file: File, source?: string) {
  const info = {
    id: uid(),
    name: file.name,
    size: file.size,
    ext: ext(file.name),
    source,
    created: now(),
    expires: 0,
  };
  entries.set(info.id, { file, info });
  urls.set(info.id, URL.createObjectURL(file));
  return info;
}
function find(id: string) {
  const item = entries.get(id);
  if (!item) throw Error("Reopen this file first.");
  return item;
}
async function getPdf(e: Entry) {
  return (e.doc ??= (async () => {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const doc = await pdf.getDocument({
      data: await e.file.arrayBuffer(),
      stopAtErrors: true,
      useSystemFonts: true,
    }).promise;
    if (doc.numPages > 100)
      throw Error("Choose a PDF with up to 100 pages in this demo.");
    return doc;
  })());
}
async function read(e: Entry): Promise<string[]> {
  const format = e.info.ext;
  if (format === "pdf") {
    const doc = await getPdf(e),
      rows = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i),
        content = await page.getTextContent();
      rows.push(
        content.items
          .map((t: any) => t.str || "")
          .join(" ")
          .replace(/\s+/g, " ")
          .trim(),
      );
    }
    return rows;
  }
  if (images.includes(format)) return [""];
  if (format === "zip") return ["Download this archive to see its contents."];
  if (["docx", "pptx", "xlsx"].includes(format)) {
    const zip = await (await import("jszip")).default.loadAsync(e.file);
    let total = 0;
    for (const file of Object.values(zip.files))
      total += (file as any)._data?.uncompressedSize || 0;
    if (total > 32 * 1024 * 1024) throw Error("Use a smaller Office document.");
    if (format === "xlsx") {
      const Excel = await import("exceljs");
      const wb = new Excel.Workbook();
      await wb.xlsx.load(await e.file.arrayBuffer());
      return wb.worksheets.map((sheet) => {
        const rows = [sheet.name];
        sheet.eachRow((row) =>
          rows.push(
            Array.from(row.values as any[])
              .slice(1)
              .map((v: any) => v?.result ?? v ?? "")
              .join(" | "),
          ),
        );
        return rows.join("\n");
      });
    }
    const names = Object.keys(zip.files)
      .filter((f) =>
        format === "docx"
          ? f === "word/document.xml"
          : /^ppt\/slides\/slide\d+\.xml$/.test(f),
      )
      .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    if (!names.length) throw Error("This Office file cannot be read.");
    return Promise.all(
      names.map(async (name) => {
        const xml = new DOMParser().parseFromString(
          await zip.files[name].async("text"),
          "application/xml",
        );
        return Array.from(xml.getElementsByTagNameNS("*", "p"))
          .map((p) =>
            Array.from(p.getElementsByTagNameNS("*", "t"))
              .map((t) => t.textContent)
              .join(""),
          )
          .join("\n");
      }),
    );
  }
  return (await e.file.text()).match(/[\s\S]{1,3000}/g) || [""];
}
const pages = (e: Entry) => (e.text ??= read(e));
async function canvasPage(e: Entry, num: number, scale = 1.4, search = "") {
  const page = await (await getPdf(e)).getPage(num),
    view = page.getViewport({ scale });
  if (view.width * view.height > 16000000)
    throw Error("Page too large for this browser. Use lower DPI.");
  const canvas = document.createElement("canvas");
  canvas.width = view.width;
  canvas.height = view.height;
  const ctx = canvas.getContext("2d")!;
  await page.render({ canvas, canvasContext: ctx, viewport: view }).promise;
  if (search) {
    const items = (await page.getTextContent()).items;
    for (const t of items) {
      if (!t.str.trim()) continue;
      const start = t.str.toLowerCase().indexOf(search.toLowerCase());
      if (
        start < 0 &&
        !search.toLowerCase().includes(t.str.trim().toLowerCase())
      )
        continue;
      const [x, y] = view.convertToViewportPoint(
        t.transform[4],
        t.transform[5],
      );
      const char = (t.width * scale) / t.str.length;
      ctx.fillStyle = "rgba(255,215,0,.4)";
      ctx.fillRect(
        x + Math.max(0, start) * char,
        y - t.height * scale,
        Math.min(t.str.length, search.length) * char,
        t.height * scale * 1.2,
      );
    }
  }
  return canvas;
}
export async function request(
  path: string,
  method: string,
  data: any,
): Promise<any> {
  const url = new URL("/" + path, location.origin),
    [, route, id, action] = url.pathname.split("/"),
    params = url.searchParams;
  if (route === "me") return me;
  if (route === "settings") {
    me.name = data.name;
    me.prefs = data;
    return { ...me };
  }
  if (route === "files") {
    if (method === "DELETE") {
      URL.revokeObjectURL(urls.get(id)!);
      urls.delete(id);
      entries.delete(id);
      for (let i = jobs.length - 1; i >= 0; i--) {
        if (jobs[i].request.files.includes(id)) jobs.splice(i, 1);
        else
          jobs[i].result.outputs = jobs[i].result.outputs?.filter(
            (f) => f.id !== id,
          );
      }
      return {};
    }
    if (method === "POST") {
      const file = data.get("file") as File;
      if (!file.size || file.size > me.max)
        throw Error("Choose a nonempty file up to 12 MB.");
      if (!Object.hasOwn(targets, ext(file.name)))
        throw Error(
          "Try a PDF, Word, PowerPoint, Excel, text, CSV, JPEG, PNG or WebP file.",
        );
      return register(file);
    }
    if (action === "preview") {
      const e = find(id),
        page = Number(params.get("page") || 1),
        q = params.get("search") || "";
      if (params.has("picture"))
        return e.info.ext === "pdf"
          ? (
              await canvasPage(e, page, params.has("thumb") ? 0.2 : 1.5, q)
            ).toDataURL()
          : urls.get(id);
      const parts = await pages(e);
      return {
        text: parts[page - 1] || "",
        count: parts.length,
        matches: parts.flatMap((t, i) =>
          q && t.toLowerCase().includes(q.toLowerCase()) ? [i + 1] : [],
        ),
      };
    }
    return Array.from(entries.values(), (e) => e.info).reverse();
  }
  if (route === "jobs") {
    if (method === "GET") return structuredClone(jobs);
    if (action === "cancel") {
      const job = jobs.find((j) => j.id === id);
      if (job && job.state === "processing") job.state = "cancelled";
      change();
      return {};
    }
    const job: Job = {
      id: uid(),
      request: data,
      state: "processing",
      steps: ["Opened selected files"],
      created: now(),
      result: {},
    };
    jobs.unshift(job);
    void run(job)
      .catch((error) => {
        if (job.state === "processing") {
          job.state = "failed";
          job.error = error.message || "Choose another format or smaller file.";
        }
      })
      .finally(change);
    return structuredClone(job);
  }
  throw Error("This feature is available in the full project.");
}
function pageList(n: number, s: string) {
  if (!s) return Array.from({ length: n }, (_, i) => i);
  const result: number[] = [];
  for (const group of s.split(",")) {
    const [a, b = a] = group.split("-").map(Number);
    if (!(
      Number.isInteger(a) &&
      Number.isInteger(b) &&
      a >= 1 &&
      a <= b &&
      b <= n
    ))
      throw Error("Page numbers must be between 1 and " + n + ".");
    for (let i = a; i <= b; i++) result.push(i - 1);
  }
  if (new Set(result).size !== result.length)
    throw Error("Choose each page only once.");
  return result;
}
async function exportText(text: string, format: string, name: string) {
  if (!text.trim())
    throw Error(
      "No selectable text found. Scanned documents require the full OCR version.",
    );
  if (format === "docx") {
    const { Document, Paragraph, Packer } = await import("docx");
    const doc = new Document({
      sections: [
        {
          children: text
            .split("\n")
            .map(
              (line) => new Paragraph({ text: line, spacing: { after: 140 } }),
            ),
        },
      ],
    });
    return new File([await Packer.toBlob(doc)], name + ".docx");
  }
  if (format === "pdf") {
    const { PDFDocument, StandardFonts } = await import("pdf-lib");
    const d = await PDFDocument.create(),
      font = await d.embedFont(StandardFonts.Helvetica);
    let page = d.addPage([595, 842]),
      y = 780;
    for (const line of text.split("\n")) {
      const words = line.match(/.{1,83}(?:\s|$)|.{1,83}/g) || [""];
      for (const part of words) {
        if (y < 52) {
          page = d.addPage([595, 842]);
          y = 780;
        }
        try {
          page.drawText(part, { font, size: 11, x: 46, y });
        } catch {
          throw Error("Choose DOCX for non-Latin text in this demo.");
        }
        y -= 17;
      }
      y -= 5;
    }
    return new File([(await d.save()) as BlobPart], name + ".pdf", {
      type: "application/pdf",
    });
  }
  return new File([text], name + "." + format, { type: "text/plain" });
}
async function writeDeck(parts: string[], t: Task, src?: Entry) {
  if(!(window as any).PptxGenJS) await new Promise<void>((resolve,reject)=>{
const el=document.createElement("script")
el.src="/slides.js";el.onload=()=>resolve();el.onerror=()=>reject(new Error("Slide writer unavailable."));document.head.append(el)
})
const PowerPoint=(window as any).PptxGenJS as typeof import("pptxgenjs").default;
  const deck = new PowerPoint();
  deck.layout = "LAYOUT_WIDE";
  const colors: Record<string, string> = {
    Forest: "176854",
    Onyx: "222332",
    Indigo: "594DDD",
  };
  const tone = colors[t.theme] || colors.Indigo;
  for (const [i, text] of parts.entries()) {
    const slide = deck.addSlide();
    if (src) {
      const canvas = await canvasPage(
        src,
        Number(text) + 1,
        (t.dpi || 120) / 72,
      );
      const scale = Math.min(13.33 / canvas.width, 7.5 / canvas.height),
        w = canvas.width * scale,
        h = canvas.height * scale;
      slide.addImage({
        data: canvas.toDataURL(),
        x: (13.33 - w) / 2,
        y: (7.5 - h) / 2,
        w,
        h,
      });
    } else {
      const dark = i % 3 === 0;
      slide.background = { color: dark ? tone : "F5F4FF" };
      slide.addText(
        (t.audience || "Study notes").toUpperCase() +
          "     /     " +
          (i + 1) +
          " OF " +
          parts.length,
        {
          x: 0.9,
          y: 0.8,
          w: 11,
          h: 0.5,
          fontSize: 15,
          color: dark ? "DFDCFF" : tone,
          bold: true,
        },
      );
      slide.addText(text, {
        x: 0.9,
        y: 1.7,
        w: 11.4,
        h: 4.6,
        fontSize: t.density === "Dense" ? 23 : 31,
        fit: "shrink",
        color: dark ? "FFFFFF" : "1E2034",
        bold: true,
      });
      if (t.notes !== false) slide.addNotes(text);
    }
  }
  return new File(
    [(await deck.write({ outputType: "blob" })) as Blob],
    "Presentation.pptx",
  );
}
function blob(
  canvas: HTMLCanvasElement,
  target: string,
  quality = 82,
): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error("Could not encode image."))),
      "image/" + (target === "jpg" ? "jpeg" : target),
      quality / 100,
    ),
  );
}
async function bitmap(e: Entry, t: Task) {
  const im = await createImageBitmap(e.file);
  const crop = t.tool === "crop",
    angle = t.tool === "rotate" ? t.angle || 90 : 0;
  const w =
      t.width || Math.round((im.width * (t.height || im.height)) / im.height),
    h = t.height || Math.round((im.height * w) / im.width);
  if (w <= 0 || h <= 0 || w * h > 16000000 || Math.max(w, h) > 10000)
    throw Error("Choose smaller positive image dimensions.");
  const c = document.createElement("canvas");
  c.width = angle % 180 ? h : w;
  c.height = angle % 180 ? w : h;
  const ctx = c.getContext("2d")!;
  if (["jpg", "jpeg", "pdf"].includes(t.target || e.info.ext)) {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((angle * Math.PI) / 180);
  if (t.tool === "grayscale") ctx.filter = "grayscale(100%)";
  if (crop) {
    if (
      !t.width ||
      !t.height ||
      (t.left || 0) + w > im.width ||
      (t.top || 0) + h > im.height
    )
      throw Error("Set a crop rectangle inside the image.");
    ctx.drawImage(im, t.left || 0, t.top || 0, w, h, -w / 2, -h / 2, w, h);
  } else ctx.drawImage(im, -w / 2, -h / 2, w, h);
  im.close();
  return c;
}
async function convert(inputs: Entry[], t: Task) {
  const files: File[] = [],
    tool = t.tool;
  if (tool === "archive") return [await zip(inputs.map((e) => e.file))];
  const { PDFDocument, degrees, rgb } = await import("pdf-lib");
  if (
    tool === "merge" ||
    (t.target === "pdf" && inputs.every((e) => images.includes(e.info.ext)))
  ) {
    const d = await PDFDocument.create();
    for (const e of inputs) {
      if (e.info.ext === "pdf") {
        const src = await PDFDocument.load(await e.file.arrayBuffer());
        for (const p of await d.copyPages(src, src.getPageIndices()))
          d.addPage(p);
      } else if (images.includes(e.info.ext)) {
        const c = await bitmap(e, { ...t, target: "pdf" });
        const image = await d.embedJpg(
          await (await blob(c, "jpg", t.quality)).arrayBuffer(),
        );
        const w = (c.width * 72) / (t.dpi || 144),
          h = (c.height * 72) / (t.dpi || 144);
        d.addPage([w, h]).drawImage(image, { x: 0, y: 0, width: w, height: h });
      } else throw Error("Select PDF files or images to merge.");
    }
    return [
      new File([(await d.save()) as BlobPart], "Combined.pdf", {
        type: "application/pdf",
      }),
    ];
  }
  for (const e of inputs) {
    const format = e.info.ext,
      name = e.file.name.replace(/\.[^.]+$/, "");
    const target = t.target || format;
    if (tool === "convert" && !targets[format]?.includes(target))
      throw Error(
        "Choose a supported output format for " + format.toUpperCase() + ".",
      );
    if (images.includes(format)) {
      const c = await bitmap(e, t);
      files.push(
        new File(
          [await blob(c, target, t.quality)],
          name + "-" + tool + "." + target,
        ),
      );
      continue;
    }
    if (tool === "convert" && textFormats.includes(target)) {
      const lines = await pages(e);
      files.push(
        await exportText(
          pageList(lines.length, t.pages)
            .map((n) => lines[n])
            .join("\n\n"),
          target,
          name,
        ),
      );
      continue;
    }
    if (format !== "pdf") throw Error("Select a compatible PDF or image.");
    const d = await PDFDocument.load(await e.file.arrayBuffer()),
      all = d.getPageIndices();
    let selected = pageList(all.length, t.pages);
    if (tool === "convert" && target === "pptx") {
      files.push(await writeDeck(selected.map(String), t, e));
      continue;
    }
    if (tool === "convert" && images.includes(target)) {
      for (const i of selected) {
        const c = await canvasPage(
          e,
          i + 1,
          Math.max(1, Math.min(t.dpi || 144, 300) / 72),
        );
        files.push(
          new File(
            [await blob(c, target, t.quality)],
            name + "-p" + (i + 1) + "." + target,
          ),
        );
      }
      continue;
    }
    if (["delete_pages", "extract_pages", "reorder"].includes(tool) && !t.pages)
      throw Error("Specify the pages first.");
    if (tool === "reorder" && selected.length !== all.length)
      throw Error("Include all pages when reordering.");
    if (tool === "delete_pages")
      selected = all.filter((i) => !selected.includes(i));
    if (!selected.length) throw Error("Keep at least one page.");
    if (["rotate", "number", "watermark"].includes(tool)) {
      for (const i of selected) {
        const p = d.getPage(i);
        if (tool === "rotate")
          p.setRotation(
            degrees((p.getRotation().angle + (t.angle || 90)) % 360),
          );
        else if (tool === "number")
          p.drawText(String(i + 1), { x: p.getWidth() / 2, y: 15, size: 11 });
        else {
          if (!t.label) throw Error("Enter watermark text.");
          p.drawText(t.label, {
            x: p.getWidth() * 0.12,
            y: p.getHeight() * 0.5,
            size: Math.min(46, (p.getWidth() * 0.75) / t.label.length),
            opacity: 0.3,
            color: rgb(0.35, 0.26, 0.87),
          });
        }
      }
      selected = all;
    } else if (
      !["reorder", "extract_pages", "delete_pages", "split"].includes(tool)
    )
      throw Error("Choose a PDF tool.");
    for (const group of tool === "split"
      ? selected.map((n) => [n])
      : [selected]) {
      const out = await PDFDocument.create();
      for (const p of await out.copyPages(d, group)) out.addPage(p);
      files.push(
        new File(
          [(await out.save()) as BlobPart],
          name +
            "-" +
            (tool === "split" ? "p" + (group[0] + 1) : tool) +
            ".pdf",
          { type: "application/pdf" },
        ),
      );
    }
  }
  return files;
}
async function zip(files: File[]) {
  const Zip = (await import("jszip")).default,
    z = new Zip();
  files.forEach((f, i) => z.file(i + 1 + "-" + f.name, f));
  return new File([await z.generateAsync({ type: "blob" })], "Files.zip");
}
const words = (s: string) =>
  (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter(
    (w) =>
      w.length > 2 &&
      !/^(and|the|are|was|were|did|what|when|where|why|how|which|this|these|that|does|there|have|you|find|about|tell|from|much|please|document|file|explain|give|can|for|who|with|has|into|our)$/.test(
        w,
      ),
  );
function plan(t: Task): Task[] {
  if (t.tool !== "auto") return [t];
  const q = t.prompt.toLowerCase();
  const get = (r: RegExp) => q.match(r)?.[1];
  const fmt =
    get(
      /\b(?:to|into|as|in)\s+(?:a |an |one |a single |single )?(docx|pptx|powerpoint|word|pdf|png|jpe?g|webp|text|txt|markdown|md)\b/,
    ) || "";
  const target =
    (
      {
        word: "docx",
        powerpoint: "pptx",
        text: "txt",
        markdown: "md",
      } as Record<string, string>
    )[fmt] || fmt;
  const width = Number(get(/(\d{2,5})\s*(?:pixels?|px|wide)/)) || 0;
  const pages = (get(/pages?\s+([\d, -]+(?:and\s+\d+)?)/) || "")
    .trim()
    .replace(/,?\s*and\s*/, ",");
  const action = (tool: string) => ({ ...t, tool, pages });
  if (/compare|differences/.test(q)) return [action("compare")];
  if (/(?:delete|remove).*pages?/.test(q)) return [action("delete_pages")];
  if (/rotate/.test(q))
    return [{ ...action("rotate"), angle: Number(get(/(90|180|270)/)) || 90 }];
  if (/split/.test(q)) return [action("split")];
  if (/extract.*text/.test(q)) return [{ ...action("convert"), target: "txt" }];
  if (/extract.*page/.test(q) && !target) return [action("extract_pages")];
  if (/merge|combine|single pdf/.test(q)) return [action("merge")];
  const tasks: Task[] = [];
  if (/presentation|slides?/.test(q))
    tasks.push({
      ...action("slides"),
      count: Number(get(/(\d+)[ -]*slides?/)) || 6,
    });
  if (/summar|key points|takeaways/.test(q))
    tasks.push({ ...action("summary"), target });
  if (/notes|study guide/.test(q)) tasks.push(action("notes"));
  if (/flash\s*cards?/.test(q))
    tasks.push({
      ...action("flashcards"),
      count: Number(get(/(\d+)\s+flash/)) || 6,
    });
  if (/quiz|mcq|questions/.test(q))
    tasks.push({
      ...action("quiz"),
      count: Number(get(/(\d+)\s+(?:mcq|question)/)) || 6,
    });
  if (tasks.length) return tasks;
  if (target || width || /compress/.test(q))
    return [
      {
        ...action(target ? "convert" : width ? "resize" : "compress"),
        target,
        width,
        quality: /compress/.test(q) ? 58 : 82,
        archive: q.includes("zip"),
      },
    ];
  if (/\bzip\b/.test(q)) return [action("archive")];
  if (/convert|translate|resize|remove|delete|create|extract|compress/.test(q))
    throw Error("Choose a supported action from the tool menu.");
  return [action("chat")];
}
async function study(inputs: Entry[], t: Task) {
  const refs: Ref[] = [],
    content: string[] = [];
  for (const e of inputs) {
    const data = await pages(e);
    data.forEach((s, i) => {
      refs.push({
        file: e.info.id,
        name: e.file.name,
        page: i + 1,
        heading: s.slice(0, 65),
        quote: s.slice(0, 120),
      });
      content.push(s);
    });
  }
  const facts = content
    .flatMap((body, i) =>
      body.split(/(?<=[.?!])\s+|\n+/).map((s) => ({ s: s.trim(), i })),
    )
    .filter((f) => f.s.length > 8);
  if (!facts.length)
    throw Error(
      "This tool needs selectable text. Open a text document or use the included sample.",
    );
  const terms = new Set(words(t.prompt));
  const count = Math.max(1, Math.min(30, t.count || 6));
  const files: File[] = [];
  const a: Answer = { text: "", mode: "Source excerpts", refs };
  if (t.tool === "compare") {
    if (inputs.length !== 2) throw Error("Select two files to compare.");
    const [l, r] = await Promise.all(
      inputs.map(async (e) => (await pages(e)).join("\n")),
    );
    const diff = (await import("diff")).diffLines(l, r, { timeout: 1000 });
    if (!diff) throw Error("Choose smaller files for comparison.");
    let left = 1,
      right = 1;
    a.changes = [];
    for (let j = 0; j < diff.length; j++) {
      const d = diff[j];
      if (!d.added && !d.removed) {
        left += d.count;
        right += d.count;
        continue;
      }
      const next = d.removed && diff[j + 1]?.added ? diff[++j] : null;
      const before = d.removed ? d.value : "",
        after = next?.value || (d.added ? d.value : "");
      a.changes.push({
        kind: next ? "Modified" : before ? "Removed" : "Added",
        before,
        after,
        line: left,
        other: right,
        numbers: String(before.match(/\d+/g)) !== String(after.match(/\d+/g)),
      });
      if (d.removed) left += d.count;
      if (after) right += next?.count || d.count;
    }
    a.text = a.changes.length + " changed blocks";
    a.mode = "Text comparison";
    files.push(
      await exportText(
        a.text +
          "\n\n" +
          a.changes
            .map((c) => c.kind + "\n- " + c.before + "\n+ " + c.after)
            .join("\n"),
        "docx",
        "Comparison",
      ),
    );
  } else if (t.tool === "chat") {
    const results = facts
      .map((f) => ({
        ...f,
        score: [...new Set(words(f.s))].filter((w) => terms.has(w)).length,
      }))
      .sort((a, b) => b.score - a.score);
    const best = results[0].score;
    const chosen = results
      .filter((r) => r.score === best && best > 0)
      .slice(0, 3);
    a.refs = chosen.map((r) => ({ ...refs[r.i], quote: r.s }));
    a.text =
      chosen.map((r, i) => r.s + " [" + (i + 1) + "]").join("\n\n") ||
      "I couldn’t find that in your files. Try a term from the document.";
  } else {
    const useful = facts.filter((f) => f.s.length > 34);
    const pool = useful.length ? useful : facts;
    const n = Math.min(
      pool.length,
      t.tool === "summary" || t.tool === "notes"
        ? Math.min(
            30,
            Number(t.length?.match(/\d+/)?.[0]) ||
              ({ Short: 3, Medium: 6, Detailed: 12 } as Record<string, number>)[
                t.length
              ] ||
              6,
          )
        : count,
    );
    const selected = Array.from(
      { length: n },
      (_, i) => pool[Math.floor((i * pool.length) / n)],
    );
    const lines = selected.map(({ s, i }) => s + " [" + (i + 1) + "]");
    a.text = lines.join("\n\n");
    if (t.tool === "slides") {
      const sections = selected.map((f, i) =>
        pool
          .slice(
            Math.floor((i * pool.length) / n),
            Math.floor(((i + 1) * pool.length) / n),
          )
          .slice(0, t.density === "Dense" ? 3 : t.density === "Light" ? 1 : 2)
          .map((f) => f.s + " [" + (f.i + 1) + "]")
          .join("\n\n"),
      );
      files.push(await writeDeck(sections, t));
      a.text =
        n +
        " editable slides from source sentences." +
        (count > n
          ? " The source had fewer suitable sentences than requested."
          : "");
    } else if (t.tool === "quiz" || t.tool === "flashcards") {
      const terms = [
        ...new Set(
          pool.flatMap((f) => words(f.s)).filter((w) => w.length >= 4),
        ),
      ];
      a.mode = "Source-based exercises";
      a.text = selected
        .map(({ s, i }, j) => {
          const answer = words(s).sort((x, y) => y.length - x.length)[0];
          if (!answer) return s;
          const front = s.replace(new RegExp(answer, "i"), "_____");
          const choices = terms
            .filter((w) => !s.toLowerCase().includes(w))
            .slice(j, j + 3);
          choices.splice(j % (choices.length + 1), 0, answer);
          return (
            j +
            1 +
            ". " +
            front +
            (t.tool === "quiz" ? "\n" + choices.join("  /  ") : "") +
            "\nAnswer · " +
            answer +
            " [" +
            (i + 1) +
            "]"
          );
        })
        .join("\n\n");
    }
    if (t.tool !== "slides" && (t.tool !== "summary" || t.target))
      files.push(await exportText(a.text, t.target || "docx", t.tool));
  }
  return { a, files };
}
async function run(job: Job) {
  const t = job.request,
    inputs = t.files.map(find);
  const tasks = plan(t),
    files: File[] = [],
    answers: Answer[] = [];
  const progress = (msg: string) => {
    job.steps.push(msg);
    change();
  };
  for (const step of tasks) {
    if (job.state === "cancelled") return;
    progress("Running " + step.tool.replaceAll("_", " "));
    if (
      [
        "summary",
        "notes",
        "chat",
        "quiz",
        "slides",
        "flashcards",
        "compare",
      ].includes(step.tool)
    ) {
      const result = await study(inputs, step);
      answers.push(result.a);
      files.push(...result.files);
    } else if (step.tool === "export")
      files.push(await exportText(step.text, step.target || "txt", "Answer"));
    else files.push(...(await convert(inputs, step)));
    progress("Finished " + step.tool.replaceAll("_", " "));
  }
  if (tasks.some((s) => s.archive) && files.length)
    files.push(await zip(files));
  if (job.state === "cancelled" || !jobs.includes(job)) return;
  job.result = { outputs: files.map((f) => register(f, job.id)), answers };
  job.state = "completed";
  progress(files.length ? "Files ready" : "Answer ready");
}
