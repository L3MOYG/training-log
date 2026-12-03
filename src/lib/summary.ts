// The session summary: computed when a session is saved and stored inside the session document, so it can be
// read later exactly as it was (targets, results, records, what it unlocked, projections, recovery data).
import { createEngine } from "../engine/core.js";
import { E, S } from "./store";
import { compute as momentumOf, levelOf } from "./momentum";

export type ExResult = {
  key: string; name: string; unit: string; bw: boolean;
  target: { load: number | null; reps: string; sets: number; status: string };
  did: { w: number; r: number; rir?: number }[];
  result: "beat" | "met" | "miss" | "partial";
  e1: number; e1Prev: number | null; pr: string | null;
  next: { status: string; load: number | null; reps: string; date: string; why: string } | null;
};
export type Summary = {
  v: 1; createdAt: string;
  durationMin: number | null; sets: number; planned: number; volume: number;
  prev: { id: string; date: string; volume: number; sets: number; durationMin: number | null } | null;
  better: number; compared: number;
  prs: { key: string; name: string; label: string }[];
  exercises: ExResult[];
  unlocks: string[];
  phase: { week: number; name: string; deload: boolean };
  projections: { key: string; name: string; unit: string; now: number; at: number; date: string; perWeek: number }[];
  xp: { gained: number; total: number; level: number; levelUp: boolean; streak: number };
  readiness?: any; health?: any;
};

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

export function computeSummary(id: string, doc: any): Summary {
  const { date, day } = doc;
  const others = S.sessions.filter((s: any) => s.id !== id);
  const after = [{ id, ...doc }, ...others].sort((a: any, b: any) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const E2: any = createEngine({ plan: S.plan, sessions: after, settings: S.settings, notes: S.notes, unit: S.unit });
  const dayP = E.planDay(day);
  const nextDate = E.scheduledDate(day, E.addDays(E.mondayIso(date), 7)); // next week's slot, as planned
  const planned = dayP ? sum(dayP.exercises.map((e: any) => Number(e.sets) || 0)) : 0;
  const prev = E.lastSameDay(date, day);
  const exercises: ExResult[] = [];
  let better = 0, compared = 0;
  const prs: Summary["prs"] = [];
  (doc.entries || []).forEach((en: any, i: number) => {
    const pex = dayP?.exercises[i];
    const ex = pex ? E.resolveEx(pex, en.key) : E.allExercises().find((e: any) => e.key === en.key) || { key: en.key, name: en.name };
    const u = E.uOf(ex.key), bw = E.isBW(ex);
    const rec = E.recommend(ex, day, date); // before this session (only earlier dates count)
    const did = (en.sets || []).filter((s: any) => s.done && Number(s.r) > 0).map((s: any) => ({ w: Number(s.w) || 0, r: Number(s.r), ...(s.rir != null ? { rir: Number(s.rir) } : {}) }));
    const tReps = String(rec.reps).split("·").map(Number);
    const tLoad = rec.load == null ? null : E.fromU(rec.load, rec.unit);
    let result: ExResult["result"] = "met";
    if (did.length < (rec.sets || did.length)) result = "partial";
    else {
      const repsOk = did.every((s: any, j: number) => !(tReps[j] || tReps[0]) || s.r >= (tReps[j] || tReps[0]));
      const tol = 0.06; // kg: lb↔kg rounding never counts as a different load
      const heavier = tLoad != null && !bw && did.some((s: any) => s.w > tLoad + tol);
      const more = did.some((s: any, j: number) => s.r > (tReps[j] || tReps[0] || 0));
      const lighter = tLoad != null && !bw && did.some((s: any) => s.w < tLoad - tol);
      result = !repsOk ? "miss" : heavier || more ? "beat" : "met";
      if (lighter) {
        // A lighter load still counts when the estimated strength shown matches or beats the target's.
        const tE1 = Math.max(...tReps.map((r) => E.e1rm(tLoad!, r || 0)));
        const dE1 = Math.max(...did.map((s: any) => E.e1rm(s.w, s.r)));
        result = dE1 >= tE1 * 1.01 ? "beat" : dE1 >= tE1 * 0.99 ? "met" : "miss";
      }
    }
    const R = E.recordsFor(ex.key, date);
    const e1 = did.length && !bw ? Math.max(...did.map((s: any) => E.e1rm(s.w, s.r))) : 0;
    let pr: string | null = null;
    if (R.n && did.length) {
      if (bw) { const b = Math.max(...did.map((s: any) => s.r)); if (b > R.reps) pr = `${b} reps (antes ${R.reps})`; }
      else if (R.e1 > 0 && e1 > R.e1 * 1.0001) pr = `e1RM ${E.fmtW(e1, u)} ${u} (+${E.fmtW(e1 - R.e1, u)})`;
    }
    if (pr) prs.push({ key: ex.key, name: ex.name, label: pr });
    const pe = E.exposures(ex.key, day, date)[0];
    if (pe && did.length) { compared++; if (E.improved(E.perf(ex, { sets: did }), E.perf(ex, pe))) better++; }
    const nr = E2.recommend(ex, day, nextDate);
    exercises.push({
      key: ex.key, name: ex.name, unit: u, bw,
      target: { load: rec.load, reps: String(rec.reps), sets: rec.sets, status: rec.status },
      did, result, e1, e1Prev: R.e1 || null, pr,
      next: { status: nr.status, load: nr.load, reps: String(nr.reps), date: nextDate, why: nr.why },
    });
  });
  const unlocks = exercises.filter((x) => x.next?.status === "increase" && x.target.status !== "increase").map((x) => x.name);
  const projections: Summary["projections"] = [];
  exercises.filter((x) => !x.bw && E.findEx(day, x.key)?.type === "Compound").slice(0, 3).forEach((x) => {
    const h = E2.historyFor(x.key), tr = E2.trendOf(h, "best"), hz = h.length ? E2.projHorizon(h[h.length - 1].date) : null;
    if (!tr || !hz || tr.slope <= 0) return;
    const last = h[h.length - 1];
    const days = (E.parseIso(hz.endIso) - E.parseIso(last.date)) / 86400000;
    projections.push({ key: x.key, name: x.name, unit: x.unit, now: E.toU(last.best, x.unit), at: E.toU(last.best + tr.slope * days, x.unit), date: hz.endIso, perWeek: E.toU(tr.slope * 7, x.unit) });
  });
  const mBefore = momentumOf(others), mAfter = momentumOf(after);
  const row = mAfter.perSession[id];
  const ph = E.phaseOf(E.mondayIso(date));
  const out: Summary = {
    v: 1, createdAt: new Date().toISOString(),
    durationMin: Number(doc.durationMin) >= 10 ? Number(doc.durationMin) : null,
    sets: doc.totals?.sets || 0, planned, volume: doc.totals?.volume || 0,
    prev: prev ? { id: prev.id, date: prev.date, volume: prev.totals?.volume || 0, sets: prev.totals?.sets || 0, durationMin: E.durationOf(prev) } : null,
    better, compared, prs, exercises, unlocks,
    phase: { week: ph.week, name: ph.name, deload: !!ph.deload },
    projections,
    xp: { gained: row?.total || 0, total: mAfter.xp, level: levelOf(mAfter.xp).level, levelUp: levelOf(mAfter.xp).level > levelOf(mBefore.xp).level, streak: mAfter.streak },
  };
  if (doc.readiness) out.readiness = doc.readiness;
  if (S.health?.[date]) out.health = S.health[date];
  return out;
}
