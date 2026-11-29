import { create } from "zustand";
import { createEngine } from "../engine/core.js";
import { docs, meta, type Doc } from "./db";
import { deleteDoc, ghMessage, listTree, readBlob, repoInfo, writeDoc, type GH } from "./github";
import { applyColors } from "./color";

// The engine reads this object live. Keep it in step with the store (applyDocs does).
export const S: any = { plan: null, sessions: [], settings: {}, notes: {}, unit: "kg" };
export const E: any = createEngine(S);

export type Accent = "indigo" | "azul" | "teal" | "ciruela" | "grafito" | "custom";
export type Colors = { accent: string; signal: string; tint: string | null; fit: boolean };
export const DEFAULT_COLORS: Colors = { accent: "#6366F1", signal: "#D97706", tint: null, fit: true };
export type Prefs = {
  theme: "system" | "light" | "dark";
  accent: Accent;
  density: "comoda" | "compacta";
  big: boolean;
  rir: boolean; // log RIR per set
  warmup: boolean;
  readiness: boolean;
  wake: boolean;
  haptics: boolean;
  colors: Colors; // used when accent is "custom" (accent, signal) and for the neutral tint
  gh?: GH;
};
export const DEFAULT_PREFS: Prefs = {
  theme: "system", accent: "indigo", density: "comoda", big: false,
  rir: true, warmup: true, readiness: true, wake: true, haptics: true, colors: DEFAULT_COLORS,
};

export type SetRow = { w: number | ""; r: number | string; done: boolean; rir?: number | null };
export type EntryEx = { key: string; name: string; sets: SetRow[] };
export type Readiness = { sleep: 0 | 1 | 2; energy: 0 | 1 | 2; pain: 0 | 1 | 2 };
export type Entry = { id: string; startedAt: string | null; entries: EntryEx[]; readiness?: Readiness | null };
// One day of recovery data: typed in the check-in or written by a future Health Connect bridge.
export type Health = { charge?: number | null; sleepH?: number | null; rhr?: number | null; hrv?: number | null; source?: string; updatedAt?: string };

export type SyncState = { status: "off" | "idle" | "syncing" | "ok" | "error" | "offline"; at?: number; msg?: string; pending: number };

type Store = {
  ready: boolean;
  rev: number;
  plan: any;
  settings: any;
  sessions: any[];
  notes: Record<string, any>;
  health: Record<string, Health>;
  prefs: Prefs;
  drafts: Record<string, Entry>;
  sync: SyncState;
};

export const useApp = create<Store>(() => ({
  ready: false, rev: 0, plan: null, settings: {}, sessions: [], notes: {}, health: {},
  prefs: DEFAULT_PREFS, drafts: {}, sync: { status: "off", pending: 0 },
}));
const set = useApp.setState;
const get = useApp.getState;

/* ---------- documents → state ---------- */
let DOCS = new Map<string, Doc>();

function applyDocs() {
  let plan = null, settings: any = {};
  const sessions: any[] = [], notes: Record<string, any> = {}, health: Record<string, Health> = {};
  for (const d of DOCS.values()) {
    if (d.deleted) continue;
    if (d.path === "plan") plan = d.data;
    else if (d.path === "settings") settings = d.data || {};
    else if (d.path.startsWith("sessions/")) sessions.push({ id: d.path.slice(9), ...d.data });
    else if (d.path.startsWith("notes/") && d.data && typeof d.data === "object") notes[d.path.slice(6)] = d.data;
    else if (d.path.startsWith("health/") && d.data && typeof d.data === "object") health[d.path.slice(7)] = d.data;
  }
  sessions.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1));
  S.plan = plan; S.settings = settings; S.sessions = sessions; S.notes = notes; S.health = health;
  S.unit = settings.unit === "lb" ? "lb" : "kg";
  const pending = [...DOCS.values()].filter((d) => d.dirty).length;
  set((s) => ({ plan, settings, sessions, notes, health, rev: s.rev + 1, sync: { ...s.sync, pending } }));
}

export async function saveDoc(path: string, data: any) {
  const old = DOCS.get(path);
  const d: Doc = { path, data, sha: old?.sha, dirty: true, updatedAt: Date.now() };
  DOCS.set(path, d);
  await docs.put(d);
  applyDocs();
  scheduleSync();
}
export async function removeDoc(path: string) {
  const old = DOCS.get(path);
  if (!old) return;
  if (!old.sha) { DOCS.delete(path); await docs.remove(path); }
  else { const d = { ...old, deleted: true, dirty: true, updatedAt: Date.now() }; DOCS.set(path, d); await docs.put(d); }
  applyDocs();
  scheduleSync();
}
export async function saveSettings(patch: Record<string, any>) {
  const next = { ...get().settings, ...patch };
  Object.keys(next).forEach((k) => next[k] == null && delete next[k]);
  await saveDoc("settings", next);
}

/* ---------- device preferences and drafts ---------- */
export function setPrefs(patch: Partial<Prefs>) {
  const prefs = { ...get().prefs, ...patch };
  set({ prefs });
  meta.set("prefs", prefs);
  applyPrefs(prefs);
  if ("gh" in patch) { lastPull = 0; scheduleSync(0); }
}
let mq: MediaQueryList | null = null;
export function applyPrefs(p: Prefs) {
  const r = document.documentElement;
  const dark = p.theme === "dark" || (p.theme === "system" && (mq ||= matchMedia("(prefers-color-scheme: dark)")).matches);
  r.dataset.theme = dark ? "dark" : "light";
  r.dataset.accent = p.accent;
  r.dataset.density = p.density;
  r.dataset.big = p.big ? "1" : "0";
  applyColors(p, dark);
  const tc = document.querySelector('meta[name="theme-color"]');
  if (tc) tc.setAttribute("content", getComputedStyle(r).getPropertyValue("--bg").trim() || (dark ? "#0D0D13" : "#F5F5F9"));
}

export async function saveHealth(date: string, patch: Partial<Health>) {
  const cur = get().health[date] || {};
  const next: any = { ...cur, ...patch, source: cur.source && cur.source !== "manual" ? cur.source : "manual", updatedAt: new Date().toISOString() };
  Object.keys(next).forEach((k) => (next[k] === "" || next[k] == null || Number.isNaN(next[k])) && delete next[k]);
  await saveDoc("health/" + date, next);
}

let draftTimer: any = null;
export function setDraft(id: string, entry: Entry | null) {
  const drafts = { ...get().drafts };
  if (entry) drafts[id] = entry; else delete drafts[id];
  set({ drafts });
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => meta.set("drafts", get().drafts), 250);
}

/* ---------- import / export ---------- */
export type Bundle = { app?: string; exportedAt?: string; plan: any; settings?: any; sessions: any[]; notes?: Record<string, any>; health?: Record<string, Health> };

export function exportBundle(): Bundle {
  const { plan, settings, sessions, notes, health } = get();
  return { app: "training-log", exportedAt: new Date().toISOString(), plan, settings, sessions: sessions.map(({ id, ...rest }) => ({ id, ...rest })), notes, health };
}

export async function importBundle(b: Bundle) {
  if (!b || !b.plan || !Array.isArray(b.sessions)) throw new Error("El archivo no es un respaldo del Training Log");
  const now = Date.now();
  const put = async (path: string, data: any) => {
    const old = DOCS.get(path);
    const d: Doc = { path, data, sha: old?.sha, dirty: true, updatedAt: now };
    DOCS.set(path, d);
    await docs.put(d);
  };
  await put("plan", b.plan);
  if (b.settings) await put("settings", b.settings);
  for (const s of b.sessions) {
    const { id, ...rest } = s;
    const sid = id || `${s.date}_${s.day}`;
    await put(`sessions/${sid}`, rest);
  }
  for (const [mon, n] of Object.entries(b.notes || {})) await put(`notes/${mon}`, n);
  for (const [day, h] of Object.entries(b.health || {})) await put(`health/${day}`, h);
  applyDocs();
  scheduleSync();
}

/* ---------- sync with GitHub ---------- */
let syncTimer: any = null;
let syncing: Promise<void> | null = null;
let lastPull = 0;
export function scheduleSync(ms = 1200) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => void syncNow(), ms);
}

export async function syncNow(force = false) {
  if (syncing) return syncing;
  const gh = get().prefs.gh;
  if (!gh?.token || !gh.owner || !gh.repo) { set((s) => ({ sync: { ...s.sync, status: "off" } })); return; }
  if (!navigator.onLine) { set((s) => ({ sync: { ...s.sync, status: "offline" } })); return; }
  syncing = (async () => {
    set((s) => ({ sync: { ...s.sync, status: "syncing", msg: undefined } }));
    try {
      // 1. push local changes
      for (const d of [...DOCS.values()].filter((x) => x.dirty)) {
        if (d.deleted) {
          await deleteDoc(gh, d.path, d.sha);
          DOCS.delete(d.path); await docs.remove(d.path);
        } else {
          const sha = await writeDoc(gh, d.path, d.data, d.sha);
          const cur = DOCS.get(d.path);
          if (cur && cur.updatedAt === d.updatedAt) { const n = { ...cur, sha, dirty: false }; DOCS.set(d.path, n); await docs.put(n); }
          else if (cur) { const n = { ...cur, sha }; DOCS.set(d.path, n); await docs.put(n); }
        }
      }
      // 2. pull remote changes (at most every 30 s unless forced)
      if (force || Date.now() - lastPull > 30_000) {
        const info = await repoInfo(gh);
        const tree = await listTree(gh, info.branch);
        for (const [path, sha] of tree) {
          const cur = DOCS.get(path);
          if (cur?.dirty || cur?.sha === sha) continue;
          const data = await readBlob(gh, sha);
          const n: Doc = { path, data, sha, updatedAt: Date.now() };
          DOCS.set(path, n); await docs.put(n);
        }
        for (const d of [...DOCS.values()]) {
          if (d.sha && !d.dirty && !tree.has(d.path)) { DOCS.delete(d.path); await docs.remove(d.path); }
        }
        lastPull = Date.now();
      }
      applyDocs();
      set((s) => ({ sync: { ...s.sync, status: "ok", at: Date.now(), msg: undefined } }));
    } catch (e) {
      applyDocs();
      set((s) => ({ sync: { ...s.sync, status: navigator.onLine ? "error" : "offline", msg: ghMessage(e) } }));
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

/* ---------- boot ---------- */
export async function init(seed?: Bundle | null) {
  const saved = (await meta.get<Prefs>("prefs")) || ({} as Partial<Prefs>);
  const prefs = { ...DEFAULT_PREFS, ...saved, colors: { ...DEFAULT_COLORS, ...(saved.colors || {}) } };
  const drafts = (await meta.get<Record<string, Entry>>("drafts")) || {};
  applyPrefs(prefs);
  set({ prefs, drafts });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyPrefs(get().prefs));
  DOCS = new Map((await docs.all()).map((d) => [d.path, d]));
  applyDocs();
  if (!DOCS.has("plan") && seed) { await importBundle(seed); for (const d of DOCS.values()) { d.dirty = !!prefs.gh; await docs.put(d); } applyDocs(); }
  set({ ready: true });
  window.addEventListener("online", () => scheduleSync(300));
  window.addEventListener("offline", () => set((s) => ({ sync: { ...s.sync, status: s.sync.status === "off" ? "off" : "offline" } })));
  document.addEventListener("visibilitychange", () => { if (!document.hidden) scheduleSync(500); });
  scheduleSync(200);
}
