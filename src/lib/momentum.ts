// Momentum: progression with incentives, derived from the history alone (nothing extra to store or sync).
// XP rewards the habits that drive results: completed work sets, finished sessions, records and full weeks.
import { E, S } from "./store";

export const XP = { set: 10, session: 50, pr: 40, week: 100 };
export type Ach = { id: string; title: string; desc: string; icon: string; date?: string };
export type SessionXP = { id: string; date: string; sets: number; session: boolean; prs: { key: string; name: string; label: string }[]; week: boolean; total: number };

export const levelFloor = (n: number) => 125 * n * (n - 1); // XP needed to reach level n (1 → 0, 2 → 250, 3 → 750…)
export function levelOf(xp: number) {
  let n = 1;
  while (levelFloor(n + 1) <= xp) n++;
  const lo = levelFloor(n), hi = levelFloor(n + 1);
  return { level: n, into: xp - lo, need: hi - lo, pct: (xp - lo) / (hi - lo) };
}
const TITLES = ["Base", "Constancia", "Ritmo", "Disciplina", "Solidez", "Fuerza", "Dominio", "Élite", "Maestría"];
export const levelTitle = (n: number) => TITLES[Math.min(TITLES.length - 1, Math.floor((n - 1) / 3))];

const ACH: Omit<Ach, "date">[] = [
  { id: "s1", title: "Primera sesión", desc: "Guardaste tu primera sesión", icon: "dumb" },
  { id: "w1", title: "Semana completa", desc: "3 de 3 sesiones en una semana", icon: "week" },
  { id: "pr1", title: "Primer récord", desc: "Superaste tu mejor marca en un ejercicio", icon: "spark" },
  { id: "t150", title: "Dentro del tiempo", desc: "Una sesión completa en menos de 2.5 h", icon: "clock" },
  { id: "s10", title: "10 sesiones", desc: "Diez sesiones registradas", icon: "dumb" },
  { id: "st4", title: "Racha de 4", desc: "4 semanas seguidas con 3 sesiones", icon: "bolt" },
  { id: "c6", title: "Ciclo completo", desc: "Entrenaste en 6 semanas distintas", icon: "refresh" },
  { id: "v100", title: "100 toneladas", desc: "100,000 kg movidos en total", icon: "chart" },
  { id: "pr25", title: "25 récords", desc: "Veinticinco marcas personales", icon: "spark" },
  { id: "s25", title: "25 sesiones", desc: "Veinticinco sesiones registradas", icon: "dumb" },
  { id: "st8", title: "Racha de 8", desc: "8 semanas seguidas con 3 sesiones", icon: "bolt" },
  { id: "v250", title: "250 toneladas", desc: "250,000 kg movidos en total", icon: "chart" },
  { id: "pr50", title: "50 récords", desc: "Cincuenta marcas personales", icon: "spark" },
  { id: "s50", title: "50 sesiones", desc: "Cincuenta sesiones registradas", icon: "dumb" },
  { id: "st12", title: "Racha de 12", desc: "12 semanas seguidas con 3 sesiones", icon: "bolt" },
  { id: "s100", title: "100 sesiones", desc: "Cien sesiones registradas", icon: "dumb" },
];

let cacheKey = "", cache: ReturnType<typeof compute> | null = null;
export function momentum() {
  const k = S.sessions.length + "|" + S.sessions.map((s: any) => s.id + (s.savedAt || "")).join(",");
  if (k !== cacheKey || !cache) { cacheKey = k; cache = compute(S.sessions); }
  return cache;
}

export function compute(list: any[]) {
  const asc = [...list].sort((a: any, b: any) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
  const best: Record<string, { e1: number; reps: number }> = {};
  const perWeek: Record<string, string[]> = {};
  const perSession: Record<string, SessionXP> = {};
  const got: Record<string, string> = {};
  const earn = (id: string, date: string) => { if (!got[id]) got[id] = date; };
  let xp = 0, sets = 0, sessions = 0, prs = 0, vol = 0;
  for (const s of asc) {
    const day = E.planDay(s.day);
    const planned = day ? day.exercises.reduce((a: number, e: any) => a + (Number(e.sets) || 0), 0) : 0;
    const row: SessionXP = { id: s.id, date: s.date, sets: 0, session: false, prs: [], week: false, total: 0 };
    for (const en of s.entries || []) {
      const done = (en.sets || []).filter((x: any) => x.done && Number(x.r) > 0);
      if (!done.length) continue;
      row.sets += done.length;
      const ex = E.findEx(s.day, en.key) || E.allExercises().find((e: any) => e.key === en.key) || { key: en.key, group: "" };
      const bw = E.isBW(ex);
      const e1 = bw ? 0 : Math.max(...done.map((x: any) => E.e1rm(Number(x.w) || 0, Number(x.r))));
      const reps = Math.max(...done.map((x: any) => Number(x.r)));
      done.forEach((x: any) => (vol += (Number(x.w) || 0) * Number(x.r)));
      const b = best[en.key];
      if (b) {
        const u = E.uOf(en.key);
        if (bw ? reps > b.reps : e1 > b.e1 * 1.001) row.prs.push({ key: en.key, name: en.name, label: bw ? `${reps} reps (antes ${b.reps})` : `e1RM ${E.fmtW(e1, u)} ${u} (+${E.fmtW(e1 - b.e1, u)})` });
      }
      best[en.key] = { e1: Math.max(b?.e1 || 0, e1), reps: Math.max(b?.reps || 0, reps) };
    }
    if (!row.sets) continue;
    sessions++; sets += row.sets; prs += row.prs.length;
    row.session = !planned || row.sets >= planned * 0.8;
    const mon = E.mondayIso(s.date);
    (perWeek[mon] ||= []);
    if (!perWeek[mon].includes(s.day)) perWeek[mon].push(s.day);
    if (perWeek[mon].length === 3 && !row.week && !Object.values(perSession).some((r) => r.week && E.mondayIso(r.date) === mon)) row.week = true;
    row.total = row.sets * XP.set + (row.session ? XP.session : 0) + row.prs.length * XP.pr + (row.week ? XP.week : 0);
    xp += row.total;
    perSession[s.id] = row;
    earn("s1", s.date);
    if (row.week) earn("w1", s.date);
    if (prs >= 1) earn("pr1", s.date);
    const d = Number(s.durationMin);
    if (d >= 10 && d <= 150 && row.session) earn("t150", s.date);
    if (sessions >= 10) earn("s10", s.date); if (sessions >= 25) earn("s25", s.date); if (sessions >= 50) earn("s50", s.date); if (sessions >= 100) earn("s100", s.date);
    if (prs >= 25) earn("pr25", s.date); if (prs >= 50) earn("pr50", s.date);
    if (vol >= 100000) earn("v100", s.date); if (vol >= 250000) earn("v250", s.date);
    if (Object.keys(perWeek).length >= 6) earn("c6", s.date);
    const st = streakAt(perWeek, mon);
    if (st >= 4) earn("st4", s.date); if (st >= 8) earn("st8", s.date); if (st >= 12) earn("st12", s.date);
  }
  const cur = E.thisMonday();
  const curDone = (perWeek[cur] || []).length;
  // A week in progress never breaks the streak; it adds to it once complete.
  let streak = streakAt(perWeek, curDone >= 3 ? cur : E.addDays(cur, -7));
  const achievements: Ach[] = ACH.map((a) => ({ ...a, date: got[a.id] }));
  const next = achievements.find((a) => !a.date) || null;
  return { xp, sets, sessions, prs, vol, streak, curDone, perSession, achievements, next, lv: levelOf(xp) };
}

// Consecutive full weeks (3 sessions). A week touched by a pause neither counts nor breaks the streak,
// unless it was completed anyway.
function streakAt(perWeek: Record<string, string[]>, mon: string) {
  let n = 0, m = mon;
  for (let k = 0; k < 520; k++, m = E.addDays(m, -7)) {
    if ((perWeek[m] || []).length >= 3) n++;
    else if (!E.pausedWeek(m)) break;
  }
  return n;
}
