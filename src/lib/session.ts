// The session being logged: building it from the plan and the engine, editing sets, saving.
// Ported from Training Log v10 (buildEntry, toggleDone, saveSession, setVariant, setExUnit, nextSet, livePR).
import { create } from "zustand";
import { E, S, removeDoc, saveDoc, saveSettings, setDraft, useApp, type Entry, type Readiness } from "./store";
import { computeSummary } from "./summary";

export type Tab = "inicio" | "hoy" | "calendario" | "progreso" | "semana" | "biblioteca" | "plan" | "ajustes";
type UI = {
  tab: Tab;
  day: string | null;
  date: string | null;
  open: number[]; // expanded exercise indices in Hoy
  progressKey: string | null;
  libKey: string | null; // exercise open in the Library (tab)
  techKey: string | null; // technique sheet opened over Hoy: closing it leaves you on the same exercise
  summaryId: string | null; // session whose summary sheet is open
  calMonth: string | null; // "YYYY-MM" shown in the calendar
  palette: boolean;
  why: number | null; // exercise index whose "why" sheet is open
  reviewWeek: string | null;
  sched: boolean; // the week's schedule sheet
};
const TABS: Tab[] = ["inicio", "hoy", "calendario", "progreso", "semana", "biblioteca", "plan", "ajustes"];
const hashTab = (): Tab => {
  const h = location.hash.replace("#", "") as Tab;
  return TABS.includes(h) ? h : "inicio";
};
export const useUI = create<UI>(() => ({
  tab: hashTab(), day: null, date: null, open: [], progressKey: null, libKey: null, techKey: null, summaryId: null, calMonth: null, palette: false, why: null, reviewWeek: null, sched: false,
}));
export function go(tab: Tab) {
  useUI.setState({ tab });
  if (location.hash !== "#" + tab) history.replaceState(null, "", "#" + tab);
  window.scrollTo({ top: 0 });
}
window.addEventListener("hashchange", () => useUI.setState({ tab: hashTab() }));

export const sid = (date: string, day: string) => `${date}_${day}`;

export function currentDayDate() {
  const ui = useUI.getState();
  const day = ui.day || E.defaultDay();
  const date = ui.date || E.nearestDateFor(day);
  return { day, date };
}
export function setDay(day: string) {
  useUI.setState({ day, date: E.nearestDateFor(day), open: [], why: null });
}
// Changing the date of a session not yet saved, inside its own week, moves that week's slot (the plan stays).
// Returns the move made, if any, so the screen can say so.
export function setDate(date: string): { day: string; from: string; to: string } | null {
  const { day, date: cur } = currentDayDate();
  const mon = E.mondayIso(cur);
  const slot = E.weekSchedule(mon).find((x: any) => x.day === day);
  let moved = null;
  if (slot && !slot.session && slot.date === cur && date !== cur && E.mondayIso(date) === mon) {
    moveSlots(mon, { [day]: date });
    moved = { day, from: cur, to: date };
  }
  useUI.setState({ date, open: [], why: null });
  return moved;
}

/* ---------- schedule ---------- */
// Move slots of one week: {B: "2026-12-03"} (null or the planned date puts it back). A draft in progress moves too.
export async function moveSlots(mon: string, changes: Record<string, string | null>) {
  const moves: Record<string, string> = { ...(S.settings.moves || {}) };
  const ui = useUI.getState(), drafts = useApp.getState().drafts;
  for (const [day, to] of Object.entries(changes)) {
    const from = E.scheduledDate(day, mon), k = E.slotKey(day, mon);
    if (!to || to === E.plannedDate(day, mon)) delete moves[k]; else moves[k] = to;
    const dest = to || E.plannedDate(day, mon);
    if (dest === from) continue;
    const d = drafts[sid(from, day)];
    if (d && !drafts[sid(dest, day)]) { setDraft(sid(dest, day), { ...d, id: sid(dest, day) }); setDraft(sid(from, day), null); }
    if (ui.day === day && ui.date === from) useUI.setState({ date: dest });
  }
  const keep = E.addDays(E.thisMonday(), -84); // twelve weeks of history is plenty
  Object.keys(moves).forEach((k) => { if (k.slice(0, 10) < keep) delete moves[k]; });
  await saveSettings({ moves });
}

// Make up a missed (or any pending) session on `to`: later pending sessions of the week slide so that, where the
// week allows it, one rest day stays between sessions. Example: B Wed missed → B Thu, C Fri → Sat.
export function makeupPlan(day: string, to: string = E.todayIso()): Record<string, string> {
  const mon = E.mondayIso(to), sunday = E.addDays(mon, 6);
  const out: Record<string, string> = { [day]: to };
  let prev = to;
  E.weekSchedule(mon)
    .filter((x: any) => x.day !== day && !x.session && x.date >= to)
    .forEach((x: any) => {
      let d = x.date;
      const rest = E.addDays(prev, 2), next = E.addDays(prev, 1);
      if (d < rest) d = rest <= sunday ? rest : next <= sunday ? next : sunday;
      if (d !== x.date) out[x.day] = d;
      prev = d;
    });
  return out;
}

/* ---------- building ---------- */
export function logExs(day: string, entry: Entry | null) {
  const d = E.planDay(day);
  return d ? d.exercises.map((ex: any, i: number) => E.resolveEx(ex, entry?.entries?.[i]?.key)) : [];
}

export function buildEntry(day: string, date: string): { entry: Entry; dirty: boolean; saved: any } | null {
  const dayP = E.planDay(day);
  if (!dayP) return null;
  const id = sid(date, day);
  const saved = S.sessions.find((s: any) => s.id === id) || null;
  const draft = useApp.getState().drafts[id] || null;
  if (draft && draft.entries?.length === dayP.exercises.length) return { entry: draft, dirty: true, saved };
  const src = draft || saved;
  const entry: Entry = {
    id,
    startedAt: src?.startedAt || null,
    readiness: src?.readiness || null,
    entries: dayP.exercises.map((pex: any) => {
      const prev = src?.entries?.find((e: any) => E.ownsKey(pex, e.key));
      const ex = E.resolveEx(pex, prev?.key);
      const rec = E.recommend(ex, day, date);
      const n = Math.max(rec.sets, prev?.sets?.length || 0);
      const pre = rec.load == null || E.isBW(ex) ? "" : E.fromU(rec.load, rec.unit);
      const sets = [];
      for (let i = 0; i < n; i++) {
        const p = prev?.sets?.[i];
        sets.push(p ? { ...p } : { w: pre, r: "", done: false, rir: null });
      }
      return { key: ex.key, name: ex.name, sets };
    }),
  };
  return { entry, dirty: !!draft, saved };
}

const clone = (e: Entry): Entry => JSON.parse(JSON.stringify(e));
function current(): { day: string; date: string; entry: Entry } | null {
  const { day, date } = currentDayDate();
  const b = buildEntry(day, date);
  return b ? { day, date, entry: clone(b.entry) } : null;
}
function commit(entry: Entry) {
  setDraft(entry.id, entry);
}

/* ---------- supersets and flow ---------- */
export const letterOf = (ex: any) => (ex?.ss || "").replace(/\d/g, "");
export function groupIdx(exs: any[], i: number) {
  const L = letterOf(exs[i]);
  if (!L) return [i];
  let a = i, b = i;
  while (a > 0 && letterOf(exs[a - 1]) === L) a--;
  while (b < exs.length - 1 && letterOf(exs[b + 1]) === L) b++;
  const out = [];
  for (let k = a; k <= b; k++) out.push(k);
  return out;
}
function nextSet(exs: any[], entry: Entry, i: number, j: number) {
  const ents = entry.entries, g = groupIdx(exs, i);
  const rounds = Math.max(...g.map((k) => ents[k].sets.length));
  const order: [number, number][] = [];
  for (let r = 0; r < rounds; r++) g.forEach((k) => { if (r < ents[k].sets.length) order.push([k, r]); });
  const pos = order.findIndex(([k, r]) => k === i && r === j);
  const undone = ([k, r]: [number, number]) => !ents[k].sets[r].done;
  const n = order.slice(pos + 1).find(undone) || order.slice(0, Math.max(0, pos)).find(undone);
  if (n) return { i: n[0], j: n[1] };
  for (let k = g[g.length - 1] + 1; k < ents.length; k++) { const r = ents[k].sets.findIndex((s) => !s.done); if (r >= 0) return { i: k, j: r }; }
  for (let k = 0; k < g[0]; k++) { const r = ents[k].sets.findIndex((s) => !s.done); if (r >= 0) return { i: k, j: r }; }
  return null;
}

/* ---------- editing ---------- */
export function toggleOpen(exs: any[], i: number) {
  const open = new Set(useUI.getState().open);
  if (open.has(i)) open.delete(i); else groupIdx(exs, i).forEach((k) => open.add(k));
  useUI.setState({ open: [...open] });
}

// Returns {pr, next} so the caller can celebrate and scroll.
export function toggleDone(i: number, j: number): { done: boolean; next: { i: number; j: number } | null; pr: string | null } {
  const c = current();
  if (!c) return { done: false, next: null, pr: null };
  const { day, date, entry } = c;
  const exs = logExs(day, entry);
  const ex = exs[i], s = entry.entries[i].sets[j];
  const prBefore = livePR(exs, entry, date, i);
  s.done = !s.done;
  let next = null;
  if (s.done) {
    const now = Date.now(), st = Date.parse(entry.startedAt || "");
    const others = entry.entries.some((en, k) => en.sets.some((x, m) => x.done && !(k === i && m === j)));
    if (!others || !isFinite(st) || now < st || now - st > E.STALE_MS) entry.startedAt = new Date(now).toISOString();
    if (s.r === "" || s.r == null) {
      const t = E.repRange(E.targetReps(E.recommend(ex, day, date), j));
      const p = E.prevExposure(ex.key, day, date)?.sets[j];
      s.r = t[0] === t[1] && t[0] ? t[0] : p ? p.r : t[0] || "";
    }
    if (useApp.getState().prefs.rir && (s.rir == null)) s.rir = null; // RIR stays as logged (optional)
    next = nextSet(exs, entry, i, j);
    const open = new Set(useUI.getState().open);
    const g = groupIdx(exs, i);
    if (g.every((k) => entry.entries[k].sets.every((x) => x.done))) g.forEach((k) => open.delete(k));
    if (next && !open.has(next.i)) groupIdx(exs, next.i).forEach((k) => open.add(k));
    useUI.setState({ open: [...open] });
  }
  commit(entry);
  const prAfter = s.done ? livePR(exs, entry, date, i) : null;
  const pr = prAfter && (!prBefore || prAfter.label !== prBefore.label) ? prAfter.label : null;
  return { done: s.done, next, pr };
}

export function setField(i: number, j: number, f: "w" | "r" | "rir", value: string) {
  const c = current();
  if (!c) return;
  const { entry } = c;
  const en = entry.entries[i], s = en.sets[j];
  if (f === "w") {
    s.w = value === "" ? "" : E.fromU(Number(value), E.uOf(en.key));
    // A load typed in the first set carries down to later sets not yet done; other sets change alone.
    if (j === 0) en.sets.forEach((x, k) => { if (k === 0 || x.done) return; x.w = s.w; });
  } else if (f === "r") s.r = value;
  else s.rir = value === "" ? null : Math.max(0, Math.min(5, Number(value)));
  commit(entry);
}

export function setLoadAll(i: number, valueInUnit: number) {
  const c = current();
  if (!c) return;
  const en = c.entry.entries[i];
  const kg = E.fromU(valueInUnit, E.uOf(en.key));
  en.sets.forEach((x) => { if (!x.done) x.w = kg; });
  commit(c.entry);
}

export function addSet(i: number) {
  const c = current(); if (!c) return;
  const en = c.entry.entries[i];
  const last = en.sets[en.sets.length - 1] || ({} as any);
  en.sets.push({ w: last.w ?? "", r: "", done: false, rir: null });
  commit(c.entry);
}
export function removeSet(i: number) {
  const c = current(); if (!c) return;
  const en = c.entry.entries[i];
  if (en.sets.length > 1) en.sets.pop();
  commit(c.entry);
}
export function setReadiness(r: Readiness | null) {
  const c = current(); if (!c) return;
  c.entry.readiness = r;
  commit(c.entry);
}
export function discardDraft() {
  const { day, date } = currentDayDate();
  setDraft(sid(date, day), null);
}

export function setVariant(i: number, vkey: string) {
  const c = current(); if (!c) return;
  const { day, date, entry } = c;
  const pex = E.planDay(day).exercises[i], en = entry.entries[i];
  if (!E.hasVar(pex) || en.key === vkey || en.sets.some((s) => s.done) || !pex.variants.some((v: any) => v.key === vkey)) return;
  const ex = E.resolveEx(pex, vkey), rec = E.recommend(ex, day, date);
  const pre = rec.load == null || E.isBW(ex) ? "" : E.fromU(rec.load, rec.unit);
  entry.entries[i] = { key: ex.key, name: ex.name, sets: Array.from({ length: rec.sets }, () => ({ w: pre, r: "", done: false, rir: null })) };
  commit(entry);
  saveSettings({ variants: { ...(S.settings.variants || {}), [pex.key]: vkey } });
}

// Switch one exercise's unit. Sets still holding the untouched suggested load are re-suggested in the new unit.
export async function setExUnit(key: string, u: "kg" | "lb") {
  if (E.uOf(key) === u) return;
  const c = current();
  const exs = c ? logExs(c.day, c.entry) : [];
  const before = exs.map((ex: any) => { if (ex.key !== key) return null; const r = E.recommend(ex, c!.day, c!.date); return r.load == null ? null : E.fromU(r.load, r.unit); });
  const units = { ...(S.settings.units || {}), [key]: u };
  S.settings = { ...S.settings, units }; // engine sees the new unit immediately
  let changed = false;
  if (c) exs.forEach((ex: any, i: number) => {
    if (ex.key !== key || before[i] == null) return;
    const r = E.recommend(ex, c.day, c.date); const pre = r.load == null ? "" : E.fromU(r.load, r.unit);
    c.entry.entries[i].sets.forEach((s) => { if (!s.done && (s.r === "" || s.r == null) && s.w !== "" && Math.abs(Number(s.w) - before[i]) < 1e-6) { s.w = pre; changed = true; } });
  });
  if (changed && useApp.getState().drafts[c!.entry.id]) commit(c!.entry);
  await saveSettings({ units });
}

/* ---------- records ---------- */
export function livePR(exs: any[], entry: Entry, date: string, i: number): { j: number; label: string } | null {
  const ex = exs[i], en = entry.entries[i];
  const R = E.recordsFor(ex.key, date);
  if (!R.n) return null;
  const done = en.sets.map((s, j) => ({ j, w: Number(s.w) || 0, r: Number(s.r) || 0, done: !!s.done })).filter((s) => s.done && s.r > 0);
  if (!done.length) return null;
  const u = E.uOf(ex.key);
  if (E.isBW(ex)) { const b = done.reduce((a, s) => (s.r > a.r ? s : a)); return b.r > R.reps ? { j: b.j, label: `Récord de reps: ${b.r} (antes ${R.reps})` } : null; }
  const b = done.reduce((a, s) => (E.e1rm(s.w, s.r) > E.e1rm(a.w, a.r) ? s : a));
  if (R.e1 > 0 && E.e1rm(b.w, b.r) > R.e1 * 1.0001) return { j: b.j, label: `e1RM ${E.fmtW(E.e1rm(b.w, b.r), u)} ${u} (antes ${E.fmtW(R.e1, u)})` };
  const hw = done.reduce((a, s) => (s.w > a.w ? s : a));
  if (R.w > 0 && hw.w > R.w + 1e-6) return { j: hw.j, label: `Serie más pesada: ${E.fmtW(hw.w, u)} ${u} (antes ${E.fmtW(R.w, u)})` };
  return null;
}

/* ---------- save / delete ---------- */
export async function saveSession(): Promise<string | null> {
  const c = current();
  if (!c) return "No hay sesión";
  const { day, date, entry } = c;
  const dayP = E.planDay(day), exs = logExs(day, entry);
  let sets = 0, volume = 0;
  const entries = entry.entries.map((en, i) => {
    const bw = E.isBW(exs[i] || {});
    const clean = en.sets.map((s) => {
      const o: any = { w: bw || s.w === "" || s.w == null ? 0 : Math.round(Number(s.w) * 10000) / 10000, r: s.r === "" ? 0 : Number(s.r), done: !!s.done };
      if (s.rir != null && (s.rir as any) !== "") o.rir = Number(s.rir);
      return o;
    });
    clean.forEach((s) => { if (s.done) { sets++; volume += s.w * s.r; } });
    return { key: en.key, name: en.name, sets: clean };
  });
  if (!entries.some((en) => en.sets.some((s) => s.done))) return "Marca al menos una serie antes de guardar";
  const prior = S.sessions.find((s: any) => s.id === entry.id);
  const now = Date.now(), st = Date.parse(entry.startedAt || "");
  const live = isFinite(st) && now >= st && now - st <= E.STALE_MS;
  const priorDur = E.durationOf(prior);
  const sameRun = prior && prior.startedAt && entry.startedAt === prior.startedAt;
  const doc: any = { date, day, dayLabel: dayP.label, unit: "kg", entries, totals: { sets, volume: Math.round(volume) }, savedAt: new Date(now).toISOString() };
  if (entry.readiness) doc.readiness = entry.readiness;
  if (live && (!priorDur || sameRun)) {
    doc.startedAt = entry.startedAt; doc.finishedAt = new Date(now).toISOString();
    const m = Math.round((now - st) / 60000); if (m >= 1) doc.durationMin = m;
  } else if (prior) {
    ["startedAt", "finishedAt", "durationMin"].forEach((k) => { if (prior[k] != null) doc[k] = prior[k]; });
    if (!doc.durationMin && priorDur) doc.durationMin = priorDur;
  }
  try { doc.summary = computeSummary(entry.id, doc); } catch (e) { console.warn("summary", e); }
  await saveDoc("sessions/" + entry.id, doc);
  setDraft(entry.id, null);
  useUI.setState({ open: [], summaryId: entry.id });
  const vs: any = {};
  dayP.exercises.forEach((pex: any, k: number) => { if (E.hasVar(pex)) vs[pex.key] = entries[k].key; });
  if (Object.keys(vs).length) await saveSettings({ variants: { ...(S.settings.variants || {}), ...vs } });
  return null;
}

export async function deleteSession() {
  const { day, date } = currentDayDate();
  const id = sid(date, day);
  setDraft(id, null);
  await removeDoc("sessions/" + id);
}

export function openSession(day: string, date: string) {
  useUI.setState({ day, date, open: [], why: null });
  go("hoy");
}
