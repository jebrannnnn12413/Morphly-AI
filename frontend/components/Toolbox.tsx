import {
  ArrowLeftRight,
  BookOpen,
  BookOpenCheck,
  ChartColumn,
  ChevronRight,
  Copy,
  Crop,
  FileArchive,
  FileImage,
  FileSearch,
  FileSpreadsheet,
  Files,
  FileStack,
  FileText,
  GalleryHorizontalEnd,
  GraduationCap,
  Image as Photo,
  Images,
  Maximize,
  MessageCircleMore,
  Minimize2,
  Palette,
  PanelsTopLeft,
  Presentation,
  Replace,
  RotateCw,
  ScanText,
  Scissors,
  Sparkles,
  SquareSplitHorizontal,
  Star,
  Text,
  X,
  Search,
  ListChecks,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { useApp } from "../lib/App";
import { tools, pdfTools, imageTools } from "../lib/api";
export const groups: [string, LucideIcon, string][] = [
  ["PDF tools", FileText, "coral"],
  ["Image tools", Photo, "blue"],
  ["Converters", ArrowLeftRight, "mint"],
  ["Documents", Files, "lilac"],
  ["Study tools", GraduationCap, "gold"],
  ["File utilities", FileArchive, "peach"],
];
export type Tool = {
  id: string;
  name: string;
  desc: string;
  group: number;
  icon: LucideIcon;
  tint: string;
  tool: string;
  target?: string;
  screen?: string;
};
const kit: Tool[] = [];
function add(
  id: string,
  name: string,
  desc: string,
  group: number,
  icon: LucideIcon,
  tint = groups[group][2],
  tool = id,
  target = "",
  screen = "",
) {
  kit.push({ id, name, desc, group, icon, tint, tool, target, screen });
}
add("pdfstudio", "PDF Studio", "Organize and edit pages", 0, FileStack);
add(
  "imagestudio",
  "Image Studio",
  "Resize, compare and export",
  1,
  Photo,
  "mint",
);
add(
  "word",
  "PDF to Word",
  "Turn PDFs into editable text",
  2,
  FileText,
  "blue",
  "convert",
  "docx",
);
add(
  "merge",
  "Merge PDF",
  "Combine files into one PDF",
  0,
  Files,
  "coral",
  "merge",
  "",
  "PDF Tools",
);
add(
  "compress",
  "Compress image",
  "Reduce image file size",
  1,
  Minimize2,
  "mint",
  "compress",
  "",
  "Image Tools",
);
add(
  "chat",
  "Chat with PDF",
  "Ask questions with citations",
  3,
  MessageCircleMore,
  "lilac",
  "chat",
  "",
  "Chat with Documents",
);
add(
  "split",
  "Split PDF",
  "Separate pages or ranges",
  0,
  Scissors,
  "peach",
  "split",
  "",
  "PDF Tools",
);
add(
  "slides",
  "Create slides",
  "Turn notes into a slide deck",
  4,
  Presentation,
  "gold",
  "slides",
  "",
  "AI Workspace",
);
add(
  "imgpdf",
  "Image to PDF",
  "Combine photos into a PDF",
  2,
  FileImage,
  "pink",
  "merge",
);
add(
  "summary",
  "Summarize",
  "Find the main points",
  3,
  Text,
  "mint",
  "summary",
  "",
  "AI Workspace",
);
add("archive", "Create ZIP", "Bundle files in one archive", 5, FileArchive);
add(
  "auto",
  "Ask Morphly",
  "Describe a file task",
  3,
  Sparkles,
  "lilac",
  "auto",
  "",
  "AI Workspace",
);
add(
  "convert",
  "Convert files",
  "Choose a new file format",
  2,
  ArrowLeftRight,
  "mint",
  "convert",
  "",
  "Convert Files",
);
add(
  "docpdf",
  "Word to PDF",
  "Export a DOCX as a PDF",
  2,
  BookOpen,
  "blue",
  "convert",
  "pdf",
);
add(
  "pptpdf",
  "PowerPoint to PDF",
  "Save slides as a document",
  2,
  PanelsTopLeft,
  "peach",
  "convert",
  "pdf",
);
add(
  "pdfppt",
  "PDF to PowerPoint",
  "One slide per page",
  2,
  Presentation,
  "peach",
  "convert",
  "pptx",
);
add(
  "png",
  "PDF to PNG",
  "Render each page as an image",
  2,
  Images,
  "pink",
  "convert",
  "png",
);
add(
  "excelpdf",
  "Excel to PDF",
  "Make a printable worksheet",
  2,
  FileSpreadsheet,
  "mint",
  "convert",
  "pdf",
);
add(
  "txt",
  "PDF to text",
  "Extract plain text",
  2,
  ScanText,
  "gold",
  "convert",
  "txt",
);
add(
  "webp",
  "Image to WebP",
  "Export a web-ready image",
  2,
  Replace,
  "blue",
  "convert",
  "webp",
);
add(
  "compare",
  "Compare documents",
  "See changes side by side",
  3,
  SquareSplitHorizontal,
  "lilac",
  "compare",
  "",
  "Document Comparison",
);
add("quiz", "Generate quiz", "Practice with questions", 4, ListChecks);
add("notes", "Study notes", "Review the key passages", 4, BookOpenCheck);
add(
  "flashcards",
  "Flashcards",
  "Make a set of revision cards",
  4,
  GalleryHorizontalEnd,
);
add(
  "batch",
  "Batch processing",
  "Process multiple files at once",
  5,
  Copy,
  "mint",
  "convert",
  "",
  "Batch Processing",
);
const icons: Record<string, LucideIcon> = {
  rotate: RotateCw,
  resize: Maximize,
  crop: Crop,
  grayscale: Palette,
  analyze: FileSearch,
  chart: ChartColumn,
};
const hints: Record<string, string> = {
  rotate: "Turn pages or photos",
  crop: "Keep part of a photo",
  resize: "Change image dimensions",
  clean: "Strip embedded details",
  grayscale: "Convert to black and white",
  delete_pages: "Keep only the pages you want",
  extract_pages: "Save a selection of pages",
  reorder: "Change the page sequence",
  number: "Label pages in order",
  watermark: "Stamp pages with text",
  ocr: "Read text from scans",
  images: "Save embedded images",
  tables: "Export rows and columns",
  translate: "Use your connected model",
  searchable: "Add a searchable text layer",
  background: "Isolate the subject",
  analyze: "Check tabular data",
  chart: "Plot spreadsheet values",
  protect: "Set a PDF password",
  unlock: "Open with a known password",
};
if (pdfTools.includes("compress"))
  add(
    "pdfcompress",
    "Compress PDF",
    "Reduce document size",
    0,
    Minimize2,
    "coral",
    "compress",
    "",
    "PDF Tools",
  );
for (const [id, label] of Object.entries(tools)) {
  if (id === "export" || kit.some((t) => t.id === id)) continue;
  const g = pdfTools.includes(id)
    ? 0
    : imageTools.includes(id)
      ? 1
      : id === "translate"
        ? 3
        : 5;
  add(
    id,
    label,
    hints[id] || "Choose a file to begin",
    g,
    icons[id] || groups[g][1],
  );
}
export const catalog = kit;
export const quick = [
  "word",
  "merge",
  "imagestudio",
  "chat",
  "pdfstudio",
  "imgpdf",
  "slides",
  "archive",
].map((id) => kit.find((t) => t.id === id)!);
export function launch(a: ReturnType<typeof useApp>, t: Tool) {
  if (t.id === "pdfstudio" || t.id === "imagestudio") {
    a.go("Landing");
    location.hash = t.id;
    return;
  }
  const view =
    t.screen ||
    (t.group === 0
      ? "PDF Tools"
      : t.group === 1
        ? "Image Tools"
        : t.group === 2
          ? "Convert Files"
          : [3, 4].includes(t.group)
            ? "AI Workspace"
            : "Home");
  a.choose(t.tool, t.target, view);
  a.setPreset(t.id);
}
export function Matches(t: Tool, q: string) {
  const words = (
    t.name +
    " " +
    t.desc +
    " " +
    groups[t.group][0] +
    " " +
    t.id +
    " " +
    (t.target || "")
  ).toLowerCase();
  return q
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((w) => words.includes(w));
}
export function Cards({ items }: { items: Tool[] }) {
  const a = useApp();
  const fav = a.me?.prefs.favourites || [];
  return (
    <div className="cardShelf">
      {items.map((t) => {
        const liked = fav.includes(t.id);
        return (
          <article key={t.id} className="toolTile">
            <button
              className="tileAction"
              onClick={() => launch(a, t)}
              aria-label={t.name}
            >
              <i className={"tint " + t.tint}>
                <t.icon size={23} />
              </i>
              <strong>{t.name}</strong>
              <p>{t.desc}</p>
            </button>
            <button
              className="pin"
              aria-label={(liked ? "Unstar " : "Star ") + t.name}
              aria-pressed={liked}
              onClick={() =>
                void a.prefs({
                  favourites: liked
                    ? fav.filter((k) => k !== t.id)
                    : [...fav, t.id],
                })
              }
            >
              <Star size={17} fill={liked ? "#ffd149" : "none"} />
            </button>
          </article>
        );
      })}
    </div>
  );
}
export function PaletteSearch() {
  const a = useApp(),
    [index, focus] = useState(0);
  const found = catalog.filter((t) => Matches(t, a.palette));
  return (
    <div
      className="modal palette"
      onKeyDown={(e) => {
        if (
          e.key === "Enter" &&
          e.target instanceof HTMLInputElement &&
          found[index]
        ) {
          e.preventDefault();
          launch(a, found[index]);
        }
        if (["ArrowDown", "ArrowUp"].includes(e.key) && found.length) {
          e.preventDefault();
          const i =
            (index + (e.key === "ArrowDown" ? 1 : -1) + found.length) %
            found.length;
          focus(i);
          e.currentTarget
            .querySelectorAll(".searchResult")
            [i]?.scrollIntoView({ block: "nearest" });
        }
      }}
    >
      <div className="row">
        <Search size={19} />
        <input
          aria-label="Find tools"
          value={a.palette}
          autoFocus
          placeholder="Find a tool…"
          onChange={(e) => {
            focus(0);
            a.setPalette(e.target.value);
          }}
        />
        <button
          className="icon"
          aria-label="Close search"
          onClick={() => a.setModal("")}
        >
          <X />
        </button>
      </div>
      {!found.length && <p>No matching tools. Try “PDF” or “image”.</p>}
      {found.map((t, i) => (
        <button
          className={"searchResult " + (i === index ? "selected" : "")}
          key={t.id}
          onClick={() => launch(a, t)}
        >
          <i className={"tint " + t.tint}>
            <t.icon size={17} />
          </i>
          {t.name}
          <small>{groups[t.group][0]}</small>
          <ChevronRight size={14} />
        </button>
      ))}
    </div>
  );
}
