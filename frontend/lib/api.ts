export type Asset = {
  id: string;
  name: string;
  ext: string;
  size: number;
  source?: string;
  created: number;
  expires: number;
  duplicate?: boolean;
};
export type Ref = {
  file: string;
  name: string;
  page: number;
  quote: string;
  heading: string;
};
export type Answer = {
  text: string;
  refs?: Ref[];
  mode: string;
  editable?: boolean;
  changes?: {
    kind: string;
    before: string;
    after: string;
    numbers: boolean;
    line: number;
    other: number;
  }[];
};
export type Task = {
  tool: string;
  files: string[];
  prompt: string;
  ai: boolean;
  target?: string;
  [key: string]: any;
};
export type Job = {
  id: string;
  request: Task;
  state: string;
  steps: string[];
  result: { outputs?: Asset[]; answers?: Answer[] };
  error?: string;
  created: number;
};
export type Prefs = {
  workflows?: Record<string, Task>;
  dark?: boolean;
  favourites?: string[];
};
export type Me = {
  demo: boolean;
  requireLogin: boolean;
  ocr: boolean;
  name: string;
  email?: string;
  provider?: string;
  targets: Record<string, string[]>;
  max: number;
  embedding: string;
  retention: number;
  google: boolean;
  reset: boolean;
  prefs: Prefs;
};
export const images =
  "jpg jpeg png webp gif avif heic bmp ico tif tiff svg".split(" ");
export const isActive = (job: Job) =>
  ["processing", "queued"].includes(job.state);
export const link = (id: string) => "/api/files/" + id + "/download";
export const preview = (id: string, p: number) =>
  "/api/files/" + id + "/preview?page=" + p;
export const size = (n: number) =>
  n >= 1048576
    ? (n / 1048576).toFixed(1) + " MB"
    : n >= 1024
      ? (n / 1024).toFixed(1) + " KB"
      : n + " B";
export async function api<T>(
  path: string,
  method = "GET",
  data?: unknown,
): Promise<T> {
  const form = data instanceof FormData;
  const r = await fetch("/api/" + path, {
    method,
    headers: {
      "X-Morphly": "web",
      ...(!form && data ? { "Content-Type": "application/json" } : {}),
    },
    body: form ? data : data ? JSON.stringify(data) : undefined,
  });
  const body = await r.json().catch(() => null);
  if (!r.ok)
    throw Error(
      typeof body?.detail === "string"
        ? body.detail
        : body?.detail?.[0]?.msg ||
            "Could not reach Morphly. Check your connection.",
    );
  return body;
}
export const tools: Record<string, string> = {
  auto: "Ask Morphly",
  convert: "Convert files",
  summary: "Summarize",
  chat: "Ask a question",
  slides: "Create presentation",
  quiz: "Generate quiz",
  notes: "Study notes",
  flashcards: "Flashcards",
  translate: "Translate",
  ocr: "Extract text · OCR",
  compare: "Compare documents",
  merge: "Merge to PDF",
  split: "Split PDF",
  compress: "Compress",
  rotate: "Rotate",
  delete_pages: "Delete pages",
  extract_pages: "Extract pages",
  reorder: "Reorder pages",
  number: "Add page numbers",
  watermark: "Watermark",
  images: "Extract images",
  tables: "Extract tables",
  searchable: "Make searchable PDF",
  protect: "Protect PDF",
  unlock: "Unlock PDF",
  resize: "Resize",
  crop: "Crop",
  grayscale: "Grayscale",
  clean: "Remove metadata",
  background: "Remove background",
  analyze: "Check columns",
  chart: "Create Excel chart",
  archive: "Create ZIP",
  export: "Export text",
};
export const pdfTools =
  "merge split compress rotate delete_pages extract_pages reorder number watermark images tables searchable protect unlock".split(
    " ",
  );
export const imageTools =
  "resize crop compress rotate grayscale clean background ocr searchable merge".split(
    " ",
  );
export const aiTools =
  "auto chat summary notes slides quiz flashcards translate compare".split(" ");
export const demoText =
  "Campus solar pilot\n\nThe engineering department installed 48 solar panels on the library roof in April. The pilot aims to reduce the library’s daytime power purchases.\n\nIn June the panels generated 2,140 kWh. The team will review the readings in September before expanding the pilot to the computer lab.";
