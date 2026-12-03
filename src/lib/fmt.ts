import { E } from "./store";

export const DAY_ES: Record<string, string> = { Monday: "Lunes", Tuesday: "Martes", Wednesday: "Miércoles", Thursday: "Jueves", Friday: "Viernes", Saturday: "Sábado", Sunday: "Domingo" };
export const FOCUS_ES: Record<string, string> = { Strength: "Fuerza", Hypertrophy: "Hipertrofia", Volume: "Volumen", Power: "Potencia" };
export const GROUP_ES: Record<string, string> = { Chest: "Pecho", Back: "Espalda", Shoulders: "Hombro", Biceps: "Bíceps", Triceps: "Tríceps", Quads: "Cuádriceps", Hamstrings: "Isquios", Glutes: "Glúteos", Calves: "Pantorrilla", Core: "Core" };
export const MUSCLE_ES: Record<string, string> = { Chest: "Pecho", Back: "Espalda", "Front delts": "Deltoide ant.", "Side delts": "Deltoide lat.", "Rear delts": "Deltoide post.", Biceps: "Bíceps", Triceps: "Tríceps", Quads: "Cuádriceps", Hamstrings: "Isquios", Glutes: "Glúteos", Calves: "Pantorrilla", Core: "Core" };
export const TYPE_ES: Record<string, string> = { Compound: "Compuesto", Isolation: "Aislamiento" };

export const dayName = (day: any) => DAY_ES[day?.label] || day?.label || "";
export const focusName = (day: any) => FOCUS_ES[day?.focus] || day?.focus || "";
// Weekday of a date: "Jueves", or "jue" when short.
export function wdName(iso: string, short = false) {
  const w = E.parseIso(iso).toLocaleDateString("es-MX", { weekday: short ? "short" : "long" }).replace(".", "");
  return short ? w : w.charAt(0).toUpperCase() + w.slice(1);
}

export function longDate(iso: string) {
  const s = E.parseIso(iso).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "short" }).replace(".", "").replace(",", "");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export const shortDate = (iso: string) => E.fmtShort(iso);

export function statusClass(st: string) {
  return st === "increase" ? "up" : st === "coach" ? "coach" : ["reduce", "reset", "deload"].includes(st) ? "down" : "";
}
export const statusLabel = (st: string) => E.STATUS[st] || st;

export function loadTxt(rec: any, ex: any) {
  if (E.isBW(ex)) return "Peso corporal";
  if (rec.load == null) return "Elige carga";
  if (rec.load === 0 && E.isAdded(ex)) return "Peso corporal";
  return `${E.fmtU(rec.load, rec.unit)} ${rec.unit}${E.isAdded(ex) && rec.load > 0 ? " lastre" : ""}`;
}
export function repsTxt(rec: any) {
  return String(rec.reps).includes("·") ? E.repTxt(String(rec.reps).split("·")) : `${rec.sets}×${rec.reps}`;
}

// Extra reps in reserve suggested by the arrival check-in. It never changes loads.
export function readinessExtra(r?: { sleep: number; energy: number; pain: number } | null, h?: { charge?: number | null; sleepH?: number | null } | null) {
  let x = 0;
  if (r) x += (r.sleep === 0 ? 1 : 0) + (r.energy === 0 ? 1 : 0) + (r.pain === 1 ? 1 : r.pain === 2 ? 2 : 0);
  if (h) {
    const c = Number(h.charge);
    if (h.charge != null && isFinite(c)) x += c < 25 ? 2 : c < 40 ? 1 : 0;
    const sl = Number(h.sleepH);
    if (h.sleepH != null && isFinite(sl) && sl < 5.5 && !(r && r.sleep === 0)) x += 1;
  }
  return Math.min(2, x);
}
export function rirPlus(rir: string, extra: number) {
  if (!extra) return rir;
  const nums = String(rir || "1").match(/\d+/g)?.map(Number) || [1];
  return nums.map((n) => n + extra).join("–");
}

// Plates per side for barbell lifts (bar 20 kg / 45 lb).
export function platesPerSide(load: number, unit: "kg" | "lb") {
  const bar = unit === "kg" ? 20 : 45;
  const set = unit === "kg" ? [25, 20, 15, 10, 5, 2.5, 1.25] : [45, 35, 25, 10, 5, 2.5];
  let side = (load - bar) / 2;
  if (side <= 0) return { bar, plates: [] as number[], rest: 0 };
  const plates: number[] = [];
  for (const p of set) while (side >= p - 1e-9) { plates.push(p); side -= p; }
  return { bar, plates, rest: Math.round(side * 100) / 100 };
}
export const BARBELL = new Set(["barbell-back-squat", "romanian-deadlift", "barbell-preacher-curl"]);

// Warm-up ramp for heavy compounds: 40/60/80% of the first working set.
export function warmup(load: number, unit: "kg" | "lb", step: number) {
  const r = (v: number) => Math.max(0, Math.round(v / step) * step);
  return [[r(load * 0.4), 5], [r(load * 0.6), 3], [r(load * 0.8), 2]].filter(([w]) => w > 0) as [number, number][];
}
