"use client";
import { createContext, useContext, useEffect, useState, useRef } from "react";
import dynamic from "next/dynamic";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Moon, Sun, X, LoaderCircle } from "lucide-react";
import { api, Me, Asset, Task, Job, Prefs, Ref, isActive } from "../lib/api";
import { PaletteSearch } from "../components/Toolbox";
import Landing from "../components/Landing";
import Workspace from "../components/Workspace";
import Auth from "../components/Auth";
const Puzzle = dynamic(() => import("../components/Puzzle"), {
  ssr: false,
  loading: () => (
    <div className="modal">
      <LoaderCircle className="spin" />
    </div>
  ),
});
const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});
type UserInterface = ReturnType<typeof useMorphly>;
const Context = createContext<UserInterface | null>(null);
export const useApp = () => useContext(Context)!;
function useMorphly() {
  const cache = useQueryClient();
  const [screen, setScreen] = useState("Landing"),
    [modal, setModal] = useState(""),
    [dark, setDark] = useState(false),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(""),
    [selection, select] = useState<string[]>([]),
    [preset, setPreset] = useState(""),
    [tool, setTool] = useState("auto"),
    [target, setTarget] = useState(""),
    [prompt, setPrompt] = useState(""),
    [ai, setAI] = useState(false),
    [focus, setFocus] = useState<Ref | null>(null),
    [options, setOptions] = useState<Record<string, any>>({}),
    [palette, setPalette] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const studioFile = useRef<File | null>(null);
  const { data: me, error } = useQuery({
    queryKey: ["me"],
    queryFn: () => api<Me>("me"),
  });
  const active = !!me;
  const filesQuery = useQuery({
    queryKey: ["files"],
    queryFn: () => api<Asset[]>("files?limit=200"),
    enabled: active,
  });
  const jobsQuery = useQuery({
    queryKey: ["jobs"],
    queryFn: () => api<Job[]>("jobs?limit=60"),
    enabled: active,
    refetchInterval: (q) => (q.state.data?.some(isActive) ? 2000 : 15000),
  });
  const files = filesQuery.data || [],
    jobs = jobsQuery.data || [];
  const selected = selection
    .map((id) => files.find((f) => f.id === id))
    .filter((f): f is Asset => !!f);
  const refresh = () =>
    Promise.all(
      ["files", "jobs"].map((k) => cache.invalidateQueries({ queryKey: [k] })),
    );
  useEffect(() => {
    if (!active) return;
    const events = new EventSource("/api/events");
    events.onmessage = () => void refresh();
    return () => events.close();
  }, [active]);
  useEffect(() => {
    const start = () => {
      const hash = location.hash;
      if (hash.startsWith("#reset=")) setModal("reset");
      else if (hash.startsWith("#workspace")) {
        setScreen("Home");
        try {
          select(JSON.parse(sessionStorage.getItem("selection") || "[]"));
        } catch {}
      } else {
        setScreen("Landing");
        setTool("auto");
        setTarget("");
        setPreset("");
        setPrompt("");
        setOptions({});
        select([]);
        setFocus(null);
      }
    };
    start();
    window.addEventListener("popstate", start);
    setDark(localStorage.getItem("theme") === "dark");
    return () => window.removeEventListener("popstate", start);
  }, []);
  useEffect(() => {
    if (me?.prefs.dark !== undefined) setDark(me.prefs.dark);
  }, [me?.prefs.dark]);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 6500);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    if (screen !== "Landing")
      sessionStorage.setItem("selection", JSON.stringify(selection));
  }, [selection, screen]);
  useEffect(() => {
    const hot = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModal("");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette("");
        setModal("palette");
      }
    };
    window.addEventListener("keydown", hot);
    return () => window.removeEventListener("keydown", hot);
  }, []);
  function go(next = "Home") {
    if (next === "Landing") {
      setAI(false);
      setPreset("");
      setFocus(null);
      setTool("auto");
      setOptions({});
      setPrompt("");
      setTarget("");
      select([]);
    }
    setScreen(next);
    setModal("");
    window.scrollTo(0, 0);
    const hash = next === "Landing" ? "" : "#workspace";
    if (location.hash !== hash) history.pushState(null, "", "/" + hash);
  }
  function choose(next: string, format = "", view = "Home") {
    setPreset("");
    setTool(next);
    setOptions({});
    setTarget(format);
    setPrompt("");
    go(view);
  }
  function reset() {
    select([]);
    setFocus(null);
    choose("auto");
  }
  async function prefs(changes: Prefs, name = me?.name) {
    try {
      const p = await api<Me>("settings", "PUT", {
        name,
        ...me?.prefs,
        ...changes,
      });
      cache.setQueryData(["me"], { ...me, ...p });
    } catch (e: any) {
      setNotice(e.message);
    }
  }
  function theme() {
    setDark(!dark);
    if (me) void prefs({ dark: !dark });
  }
  async function submit(data: Partial<Task> = {}, ids = selection) {
    if (!ids.length) {
      setNotice("Choose at least one file first.");
      input.current?.click();
      return;
    }
    const body = { files: ids, tool, prompt, target, ai, ...data };
    try {
      const result = await api<Job>("jobs", "POST", body);
      cache.setQueryData<Job[]>(["jobs"], (old = []) => [
        result,
        ...old.filter((j) => j.id !== result.id),
      ]);
      setPrompt("");
      await refresh();
      return result;
    } catch (e: any) {
      setNotice(e.message);
    }
  }
  async function upload(list: File[], append = false, command = "") {
    if (!list.length) return;
    if (!me) {
      setNotice("Waiting for the API. Check your server and try again.");
      return;
    }
    const ids: string[] = append ? selected.map((f) => f.id) : [];
    const failures: string[] = [];
    for (const [i, file] of list.slice(0, 20).entries()) {
      setBusy("Uploading " + (i + 1) + " of " + Math.min(list.length, 20));
      try {
        const data = new FormData();
        data.append("file", file);
        const f = await api<Asset>("files", "POST", data);
        if (!ids.includes(f.id)) ids.push(f.id);
        if (f.duplicate) setNotice("Opened your existing copy of " + f.name);
      } catch (e: any) {
        failures.push(file.name + " — " + e.message);
      }
    }
    setBusy("");
    if (failures.length) setNotice(failures.join(" · "));
    if (!ids.length) return;
    if (list.length > 20) setNotice("Only the first 20 files were added.");
    await cache.fetchQuery({
      queryKey: ["files"],
      queryFn: () => api<Asset[]>("files?limit=200"),
    });
    setFocus(null);
    select(ids);
    go(
      [
        "Landing",
        "My Files",
        "Recent Activity",
        "Settings",
        "Favourites",
      ].includes(screen)
        ? "Home"
        : screen,
    );
    if (command.trim() && !failures.length && tool === "auto")
      await submit(
        {
          tool: "auto",
          prompt: command,
          target: "",
          ai: screen === "Landing" ? false : ai,
        },
        ids,
      );
  }
  function open(f: Asset) {
    select([f.id]);
    setFocus(null);
    choose("auto");
  }
  function cite(r: Ref) {
    if (screen === "Recent Activity") go("Home");
    setFocus({ ...r });
    if (!selection.includes(r.file)) select([r.file]);
  }
  return {
    screen,
    preset,
    setPreset,
    go,
    modal,
    setModal,
    me,
    error,
    files,
    jobs,
    selected,
    selection,
    select,
    open,
    focus,
    cite,
    setFocus,
    choose,
    reset,
    dark,
    theme,
    notice,
    setNotice,
    busy,
    tool,
    target,
    setTarget,
    options,
    setOptions,
    prompt,
    setPrompt,
    ai,
    setAI,
    submit,
    upload,
    input,
    studioFile,
    refresh,
    prefs,
    palette,
    setPalette,
    loading: filesQuery.isLoading,
  };
}
export function Theme() {
  const a = useApp();
  return (
    <button className="icon" aria-label="Toggle theme" onClick={a.theme}>
      {a.dark ? <Sun /> : <Moon />}
    </button>
  );
}
function App() {
  const a = useMorphly();
  return (
    <Context.Provider value={a}>
      <input
        type="file"
        multiple
        hidden
        ref={a.input}
        onChange={(e) => {
          void a.upload(
            Array.from(e.target.files || []),
            a.screen !== "Landing",
            a.screen === "Landing" || !a.selected.length ? a.prompt : "",
          );
          e.target.value = "";
        }}
      />
      {a.screen === "Landing" ? <Landing /> : <Workspace />}
      {a.modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) a.setModal("");
          }}
          role="dialog"
          aria-modal="true"
        >
          {a.modal === "puzzle" ? (
            <Puzzle />
          ) : a.modal === "palette" ? (
            <PaletteSearch />
          ) : (
            <Auth />
          )}
        </div>
      )}
      {(a.notice || a.error || a.busy) && (
        <div className="toast row" role="status">
          {a.busy && <LoaderCircle className="spin" />}
          {a.busy ||
            a.notice ||
            (a.error
              ? "Could not connect to the API. Start the backend and reload."
              : "")}
          <button
            className="icon"
            aria-label="Dismiss"
            onClick={() => a.setNotice("")}
          >
            <X />
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
export default function Page() {
  return (
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>
  );
}
