// Progression engine ported verbatim from Training Log v10 (log.html). The state object S carries
// {plan, sessions (newest first), settings, notes, unit}; every function reads it live, so callers mutate S
// (or pass a fresh one) and call again. Only user-facing strings were translated to Spanish.
/* eslint-disable */
// @ts-nocheck
export function createEngine(S){
const GROUPS = ["Chest","Back","Shoulders","Biceps","Triceps","Quads","Hamstrings","Glutes","Calves","Core"];
const TYPES = ["Compound","Isolation"];
const DAY_WEEKDAY = {A:1,B:3,C:5};
const KG_PER_LB = 0.45359237;
const ADDED_LOAD = new Set(["weighted-pull-up","pull-up","dips"]); // logged as load added to bodyweight
// Load added on top of bodyweight (vest, belt, ankle weights): the three lifts above, or Load = "Added" in Plan.
const isAdded = ex => !!ex && (ADDED_LOAD.has(ex.key) || ex.load==="added");
const CYCLE = 6;

const DAY_MS = 86400000;
const pad = n => String(n).padStart(2,"0");
const iso = d => d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const parseIso = s => { const [y,m,d] = s.split("-").map(Number); return new Date(y,m-1,d); };
function mondayOf(d){ const x = new Date(d); const wd = (x.getDay()+6)%7; x.setDate(x.getDate()-wd); x.setHours(0,0,0,0); return x; }
const mondayIso = s => iso(mondayOf(parseIso(s)));
const addDays = (s,n) => { const d = parseIso(s); d.setDate(d.getDate()+n); return iso(d); };
const weeksBetween = (a,b) => Math.round((parseIso(b)-parseIso(a))/(7*DAY_MS));
function fmtShort(s){ return parseIso(s).toLocaleDateString("es-MX",{month:"short",day:"numeric"}).replace(".",""); }
function fmtRange(mon){ return fmtShort(mon) + " – " + fmtShort(addDays(mon,6)); }
// Today's training day, by this week's schedule (moves included): today's pending slot, else today's saved one,
// else the next pending slot of the week. Falls back to the weekday rule when the plan has no days.
function defaultDay(){
  const t = todayIso(), w = weekSchedule(thisMonday());
  const x = w.find(s => s.date===t && !s.session && !s.paused) || w.find(s => s.date===t && s.session) || w.find(s => !s.session && !s.paused && s.date>t);
  if (x) return x.day;
  if (pauseAt(t)){ const n = nextSlot(); if (n) return n.day; }
  const wd = new Date().getDay(); if (wd<=1) return "A"; if (wd<=3) return "B"; return "C";
}
const todayIso = () => iso(new Date());
const thisMonday = () => iso(mondayOf(new Date()));

/* ---------- units ---------- */
// Each exercise has its own unit (settings.units[key]); S.unit is the default for new exercises and for totals.
// Loads are always stored in kg, so switching units never rewrites history.
const uOf = key => { const u = S.settings?.units?.[key]; return (u==="kg"||u==="lb") ? u : S.unit; };
const toU = (kg, u=S.unit) => u==="lb" ? kg/KG_PER_LB : kg;
const fromU = (v, u=S.unit) => u==="lb" ? v*KG_PER_LB : v;
function fmtU(v, u=S.unit){ if (v==null || v==="" || isNaN(v)) return "–"; const d = u==="lb" ? 10 : 100; return String(Math.round(Number(v)*d)/d); }
const fmtW = (kg, u=S.unit) => (kg==null || kg==="" || isNaN(kg)) ? "–" : fmtU(toU(Number(kg), u), u);
function incU(ex, u=uOf(ex.key)){
  const kg = Number(ex.inc)||0;
  if (u==="kg") return kg;
  if (ex.incLb!=null && ex.incLb!=="") return Number(ex.incLb)||0;
  if (!kg) return 0; if (kg<=1.25) return 2.5; if (kg<=2.5) return 5; return Math.round(kg/KG_PER_LB/5)*5;
}
// Load rounding step = the exercise's increment (the smallest jump available on that equipment).
function stepU(ex, u=uOf(ex.key)){ const inc = incU(ex, u); return inc > 0 ? inc : (u==="kg" ? 0.5 : 1); }
function snap(v, st, mode){ const k = v/st; const n = mode==="down" ? Math.floor(k+1e-6) : mode==="up" ? Math.ceil(k-1e-6) : Math.round(k); return Math.max(0, Math.round(n*st*100)/100); }
const minAdd = (u=S.unit) => u==="kg" ? 2.5 : 5;

/* ---------- helpers ---------- */
function repRange(r){ const nums = String(r).match(/\d+/g); if(!nums) return [0,0]; const a = nums.map(Number); return [Math.min(...a), Math.max(...a)]; }
function rirNum(r){ const nums = String(r??"").match(/\d+(\.\d+)?/g); if(!nums) return 1; const a = nums.map(Number); return a.reduce((x,y)=>x+y,0)/a.length; }
const e1rm = (w,r) => (w>0 && r>0) ? w*(1+Math.min(r,15)/30) : 0;
// Bodyweight exercises log reps only. Set per exercise in Plan (Load column); core work without an increment defaults to it.
const isBW = ex => ex.load==="bodyweight" || (ex.load!=="weight" && ex.load!=="added" && !(Number(ex.inc)>0) && ex.group==="Core");
// Weekly set counting: primary muscles count 1 set, secondary 0.5 (Pelland et al. 2024 fractional method).
const MUSCLES = ["Chest","Back","Front delts","Side delts","Rear delts","Biceps","Triceps","Quads","Hamstrings","Glutes","Calves","Core"];
const MUSCLE_MAP = {
  "barbell-back-squat":[["Quads","Glutes"],[]], "weighted-pull-up":[["Back"],["Biceps"]], "pull-up":[["Back"],["Biceps"]],
  "smith-incline-press":[["Chest"],["Front delts","Triceps"]], "seated-leg-curl":[["Hamstrings"],[]], "cable-lateral-raise":[["Side delts"],[]],
  "dumbbell-overhead-triceps-extension":[["Triceps"],[]], "bayesian-cable-curl":[["Biceps"],[]], "standing-calf-raise":[["Calves"],[]],
  "cable-crunch":[["Core"],[]], "reverse-crunch":[["Core"],[]], "pallof-press":[["Core"],[]],
  "romanian-deadlift":[["Hamstrings","Glutes"],[]], "seated-overhead-press":[["Front delts"],["Side delts","Triceps"]],
  "chest-supported-t-bar-row":[["Back"],["Rear delts","Biceps"]], "bulgarian-split-squat":[["Quads","Glutes"],[]],
  "dips":[["Chest","Triceps"],["Front delts"]], "single-arm-lat-pulldown":[["Back"],["Biceps"]], "leg-extension":[["Quads"],[]],
  "dumbbell-preacher-curl":[["Biceps"],[]], "barbell-preacher-curl":[["Biceps"],[]], "preacher-curl":[["Biceps"],[]], "reverse-pec-deck":[["Rear delts"],[]], "hammer-grip-curl":[["Biceps"],[]], "machine-biceps-curl":[["Biceps"],[]], "pec-deck":[["Chest"],[]]
};
const musclesOf = ex => MUSCLE_MAP[ex.key] || [[ex.group==="Shoulders" ? "Side delts" : ex.group], []];
// Exercises with variants (Preacher Curl: dumbbell or barbell) keep a separate history and progression per variant:
// the plan entry holds the shared prescription, each variant its own key, name, increment and unilateral flag.
const hasVar = ex => Array.isArray(ex?.variants) && ex.variants.length > 0;
function lastVariant(ex){
  for (const s of S.sessions){ const en = (s.entries||[]).find(e => ex.variants.some(v => v.key===e.key)); if (en) return en.key; }
  return null;
}
function resolveEx(ex, vkey){
  if (!hasVar(ex)) return ex;
  const pick = ex.variants.find(v => v.key===vkey) || ex.variants.find(v => v.key===S.settings?.variants?.[ex.key])
    || ex.variants.find(v => v.key===lastVariant(ex)) || ex.variants[0];
  const {label, note, ...own} = pick;
  return {...ex, ...own, note: [ex.note, note].filter(Boolean).join(" "), planKey: ex.key, vlabel: label};
}
const ownsKey = (ex, key) => ex.key===key || (hasVar(ex) && ex.variants.some(v => v.key===key));
// The plan exercise for a logged key on one day, resolved to that variant.
function findEx(dayId, key){ const e = planDay(dayId)?.exercises.find(x => ownsKey(x, key)); return e ? resolveEx(e, key) : null; }
function allExercises(){
  const map = new Map();
  (S.plan?.days||[]).forEach(d => d.exercises.forEach(e => {
    (hasVar(e) ? e.variants.map(v => resolveEx(e, v.key)) : [e]).forEach(x => { if (!map.has(x.key)) map.set(x.key, x); });
  }));
  return [...map.values()];
}
// Resolved exercises of the session open in the Log (variant as chosen for this entry).
function logExs(){ const d = planDay(S.day); return d ? d.exercises.map((ex,i) => resolveEx(ex, S.entry?.entries?.[i]?.key)) : []; }
// Bodyweight (kg) is only used to size load jumps on weighted pull-ups and dips, where the logged load is the added load.
const bodyKg = () => { const v = Number(S.settings?.bodyweight); return v >= 30 && v <= 250 ? v : 75; };
function sessionId(date,day){ return date+"_"+day; }
function planDay(id){ return (S.plan?.days||[]).find(d => d.id===id); }
const dayLabel = id => planDay(id)?.label || id;

/* ---------- progression engine ---------- */
// Exposures of one exercise (optionally one session day) strictly before `before`, newest first.
// Logged reps in reserve of a set (v11): a number 0–10, else undefined (the target RIR is assumed).
const rirOf = x => (x && x.rir!=null && x.rir!=="" && isFinite(Number(x.rir)) && Number(x.rir)>=0 && Number(x.rir)<=10) ? Number(x.rir) : undefined;
function exposures(key, day, before){
  const out = [];
  for (const s of S.sessions){
    if (before && s.date >= before) continue;
    if (day && s.day !== day) continue;
    const en = (s.entries||[]).find(e => e.key===key); if (!en) continue;
    const sets = (en.sets||[]).filter(x => x.done && Number(x.r)>0).map(x => ({w:Number(x.w)||0, r:Number(x.r), q: rirOf(x)}));
    if (sets.length) out.push({date:s.date, day:s.day, sets});
  }
  return out;
}
function perf(ex, exp){
  const top = Math.max(...exp.sets.map(s=>s.w));
  if (isAdded(ex) || top===0) return {kind:"reps", load:top, v: exp.sets.filter(s=>s.w>=top-1e-6).reduce((a,s)=>a+s.r,0)};
  return {kind:"e1rm", load:top, v: Math.max(...exp.sets.map(s=>e1rm(s.w,s.r))), reps: exp.sets.filter(s=>s.w>=top-1e-6).reduce((a,s)=>a+s.r,0)};
}
// At the same load, progress is counted in total reps (the e1RM formula is capped at 15 reps, so high-rep work
// would otherwise never register a gain); across loads it is the estimated 1RM.
const sameLoad = (a,b) => Math.abs(a.load-b.load) < 1e-6;
const improved = (a,b) => a.kind==="e1rm" ? (sameLoad(a,b) ? a.reps > b.reps : a.v > b.v*1.005) : (a.load > b.load+1e-6 || (sameLoad(a,b) && a.v > b.v));
const declined = (a,b) => a.kind==="e1rm" ? (sameLoad(a,b) ? a.reps < b.reps - 1 : a.v < b.v*0.97) : (a.load < b.load-1e-6 || (sameLoad(a,b) && a.v < b.v));

// 6-week cycle: week 1 adaptation, 2–5 accumulation, 6 deload. An accepted early deload restarts the cycle after it.
function firstWeek(){ const s = S.sessions[S.sessions.length-1]; return s ? mondayIso(s.date) : thisMonday(); }
function phaseOf(mon){
  const dl = S.settings.deloadWeek || null;
  if (dl && mon===dl) return {week:CYCLE, name:"Descarga", deload:true, early:true};
  let start = S.settings.cycleStart || firstWeek();
  for (const p of pauses()) if (pauseDays(p) >= LONG_PAUSE && mon >= mondayIso(p.until)){ const r = restartOf(p); if (r > start) start = r; }
  if (dl && mon > dl && addDays(dl,7) > start) start = addDays(dl,7);
  const w = weeksBetween(start, mon);
  const cw = w < 0 ? 1 : (w % CYCLE) + 1;
  return {week:cw, name: cw===1 ? "Adaptación" : cw===CYCLE ? "Descarga" : "Acumulación", deload: cw===CYCLE, adapt: cw===1};
}

/* Double progression with a rep reset (Plotkin et al. 2022; Helms et al.):
   1. Hold the load and add reps, about one per set per session, until every set reaches the top of the range.
   2. Then raise the load so the predicted reps fall back to the bottom of the range, and climb again.
   The new load comes from the last session's estimated 1RM, counting reps in reserve (Epley):
   e1RM = load × (1 + (reps + RIR)/30); load for r reps = e1RM / (1 + (r + RIR)/30).
   Jumps are capped (10% compounds, 15% isolation) and never smaller than the exercise's increment. When even
   the smallest increment would drop reps below the range (light dumbbells, cable stacks), reps go past the top
   (up to 3 more) before the jump. */
const MAX_JUMP = {Compound:0.10, Isolation:0.15};
const OVERSHOOT = 3;
const loadFor = (e1, reps, rir) => e1/(1 + (reps + rir)/30);
const repsAt = (e1, load, rir) => load > 0 ? Math.floor(30*(e1/load - 1) - rir + 0.2) : 0;
const effRir = (ex, ph) => rirNum(ex.rir) + (ph && ph.adapt ? 1 : 0);
function minNext(ex, u, top){
  const st = stepU(ex, u), inc = incU(ex, u);
  let L = snap(top + (inc > 0 ? inc : minAdd(u)), st, "up"); if (L <= top + 1e-9) L = snap(top + st, st, "up");
  return L;
}
// reps: what was done at `top` (unit u). Returns the next load and the rep target, or an overshoot target.
function jumpPlan(ex, u, top, reps, rir, qs){
  const [lo,hi] = repRange(ex.reps); const st = stepU(ex, u);
  const off = isAdded(ex) ? toU(bodyKg()*(Number(ex.bwShare)>0 ? Number(ex.bwShare) : 1), u) : 0;   // added-load lifts: size the jump on the share of bodyweight moved + added load
  const T = top + off;
  const e1 = Math.max(...reps.map((r,i) => T*(1 + (r + (qs?.[i] ?? rir))/30)));   // v11: logged RIR when present
  const minL = minNext(ex, u, top);
  const cap = T*(1 + (MAX_JUMP[ex.type] || 0.10));
  let L = snap(Math.min(loadFor(e1, lo, rir), cap) - off, st, "down");
  if (L < minL) L = minL;
  const pred = repsAt(e1, L + off, rir);
  if (pred < lo){
    const need = Math.ceil(30*((minL + off)*(1 + (lo + rir)/30)/T - 1) - rir);
    const over = Math.min(hi + OVERSHOOT, Math.max(hi + 1, need));
    if (Math.min(...reps) < over) return {hold:true, over, minL};
  }
  return {load:L, target: Math.max(lo, Math.min(hi - 1, pred)), pred, e1:e1 - (off ? off : 0)};
}
const uniform = (n, r) => Array.from({length:n}, () => r).join("·");
function repTxt(arr){ return arr.length && arr.every(r => r===arr[0]) ? `${arr.length}×${arr[0]}` : arr.join("·"); }

function engineRecommend(ex, day, asOf){
  const ph = phaseOf(mondayIso(asOf));
  const [lo,hi] = repRange(ex.reps); const n = Number(ex.sets)||0;
  const u = uOf(ex.key);
  const st = stepU(ex, u);
  const rir = effRir(ex, ph);
  const hist = exposures(ex.key, day, asOf);
  const last = hist[0] || null;
  const base = {status:"hold", load:null, reps:ex.reps, sets:n, why:"", last, phase:ph, unit:u};
  const lastU = last ? last.sets.map(s => ({w:Math.round(toU(s.w, u)*1000)/1000, r:s.r, q:s.q})) : [];
  const top = last ? Math.max(...lastU.map(s=>s.w)) : null;
  const start = Math.min(hi, lo + 1);

  if (ph.deload){
    return {...base, status:"deload", load: top, sets: Math.max(1, Math.ceil(n/2)), reps: last ? String(Math.max(lo, Math.min(...lastU.filter(s=>s.w>=top-1e-6).map(s=>s.r)) - 1)) : ex.reps,
      why: last ? "Semana de descarga: la mitad de las series con la misma carga, a 3–4 reps del fallo" : "Semana de descarga: la mitad de las series, cargas ligeras, RIR 3–4"};
  }
  if (!last){
    const other = exposures(ex.key, null, asOf).filter(e => e.day !== day);
    if (isBW(ex)) return {...base, status:"new", reps: uniform(n, start), why:`Peso corporal: registra solo reps. Empieza con unas ${start} por serie y suma reps cada sesión`};
    if (other.length && !isAdded(ex)){
      const o = other[0];
      const oex = findEx(o.day, ex.key);
      const e1 = Math.max(...o.sets.map(s => toU(s.w, u)*(1 + (s.r + rirNum(oex?.rir))/30)));
      let load = snap(loadFor(e1, start, rir), st);
      if (repsAt(e1, load, rir) < lo) load = snap(loadFor(e1, start, rir), st, "down");
      const r = Math.max(lo, Math.min(hi, repsAt(e1, load, rir)));
      const oTop = Math.max(...o.sets.map(s=>s.w));
      return {...base, status:"estimate", load, reps: uniform(n, r), why:`Estimado desde ${dayLabel(o.day)} (${fmtW(oTop, u)} ${u} × ${o.sets.map(s=>s.r).join("·")}): unas ${r} reps a RIR ${ex.rir||"1"}`};
    }
    if (isAdded(ex)) return {...base, status:"new", load: Number(ex.inc)>0 ? null : 0, reps: uniform(n, start), why: Number(ex.inc)>0 ? `Primera sesión: añade el lastre que deje ${ex.rir||"1"} reps en reserva a ${start} reps` : "Peso corporal. Registra 0 si no usas lastre"};
    return {...base, status:"new", reps: uniform(n, start), why:`Primera sesión: elige una carga que levantes ${start} reps con ${ex.rir||"1"} en reserva; luego suma reps antes que carga`};
  }

  const work = lastU.filter(s => s.w >= top-1e-6);
  const workR = Array.from({length:n}, (_,i) => work[i]?.r ?? work[work.length-1]?.r ?? lo);
  const hitAll = hi>0 && work.length >= n && work.every(s => s.r >= hi);
  const tooHeavy = lo>0 && work.filter(s => s.r < lo).length >= Math.ceil(work.length/2);
  const P = hist.slice(0,3).map(e => perf(ex,e));
  const nearTop = hi>0 && work.length >= n && work.every(s => s.r >= hi - 3);   // a plateau a few reps from the top is not reset
  const stalled = hist.length >= 3 && !hitAll && !nearTop && !improved(P[0],P[1]) && !improved(P[1],P[2]);
  const declining = hist.length >= 3 && declined(P[0],P[1]) && declined(P[1],P[2]);
  const climb = workR.map(r => Math.min(hi, r + 1));
  const e1Last = Math.max(...work.map(s => s.w*(1 + (s.r + (s.q ?? rir))/30)));
  const extra = {hitAll, stalled, declining, top};

  // First session back after a long pause: repeat the last session, no progression yet.
  const back = pauses().find(p => pauseDays(p) >= LONG_PAUSE && last.date < p.until && asOf >= p.until);
  if (back){
    const gap = Math.round((parseIso(asOf) - parseIso(last.date))/DAY_MS);
    return {...base, ...extra, status:"return", load: isBW(ex) ? null : top, reps: workR.join("·"),
      why:`Regreso tras ${gap} días: repite lo del ${fmtShort(last.date)} (${isBW(ex) ? "" : fmtU(top, u)+" "+u+" × "}${workR.join("·")}) y vuelve a progresar desde la siguiente`};
  }

  if (isBW(ex)){
    if (hitAll) return {...base, ...extra, status:"increase", reps: uniform(n, lo), why:`Llegaste a ${hi} en todas las series: ${ex.group==="Core" ? "hazlo más difícil (banco inclinado o tobillera) y reinicia en " + lo + " reps" : "haz la excéntrica en 3 s y reinicia en " + lo + " reps, o cambia la carga a Peso en el Plan"}`};
    return {...base, ...extra, status:"hold", reps: climb.join("·"), why:`Misma variante: busca ${climb.join("·")} reps`};
  }
  if (tooHeavy){
    const load = Math.min(snap(top*0.95, st, "down"), snap(top - st, st, "down"));
    return {...base, ...extra, status:"reduce", load, reps: uniform(n, lo), why:`${work.filter(s=>s.r<lo).length} de ${work.length} series quedaron bajo ${lo} reps: baja la carga ~5% y reconstruye desde ${lo}`};
  }
  if (hitAll){
    const j = jumpPlan(ex, u, top, work.map(s => s.r), rir, work.map(s => s.q));
    if (j.hold){
      const t = workR.map(r => Math.min(j.over, r + 1));
      return {...base, ...extra, status:"hold", load: top, reps: t.join("·"), over: j.over,
        why:`Tope del rango alcanzado, pero el salto mínimo (${fmtU(j.minL, u)} ${u}) es demasiado para esta carga: primero llega a ${j.over} reps por serie`};
    }
    const add = j.load - top;
    return {...base, ...extra, status:"increase", load: j.load, reps: uniform(n, j.target), jump: add,
      why:`${hi}+ en las ${work.length} series: +${fmtU(add, u)} ${u} y reinicia en ${j.target} reps; luego vuelve a subir hasta ${hi}`};
  }
  if (stalled){
    const load = snap(top*0.9, st, "down");
    const r = Math.max(lo, Math.min(hi - 1, repsAt(e1Last, load, rir)));
    return {...base, ...extra, status:"reset", load, reps: uniform(n, r), why:`Sin progreso en las últimas 3 sesiones: baja ~10% y reconstruye desde ${r} reps`};
  }
  if (work.length < n && last.sets.length < n){
    return {...base, ...extra, status:"hold", load: top, reps: climb.join("·"), why:`${last.sets.length} de ${n} series la vez pasada: repite la carga y completa todas`};
  }
  return {...base, ...extra, status:"hold", load: top, reps: climb.join("·"), why:`Misma carga: una rep más por serie (${climb.join("·")}) hasta ${hi} en todas`};
}

// Projected sessions for one exercise on one day, starting from today's call and assuming each target is met:
// +1 rep per set while below the top, a load jump with a rep reset at the top, deload weeks held flat.
function progressionPath(ex, day, rec, fromDate, count){
  if (isBW(ex) || rec.load==null || !["hold","increase","reduce","reset","estimate","coach"].includes(rec.status)) return [];
  const [lo,hi] = repRange(ex.reps); const n = rec.sets || Number(ex.sets) || 1; const u = rec.unit;
  let load = rec.load, reps = Array.from({length:n}, (_,i) => Number(targetReps(rec, i)) || lo);
  const out = [{date: fromDate, load, reps:[...reps], kind: rec.status==="increase" ? "jump" : "now"}];
  let d = fromDate, guard = 0;
  while (out.length < count && guard++ < count*3){
    d = addDays(d, 7);
    const ph = phaseOf(mondayIso(d));
    if (ph.deload){ out.push({date:d, load, reps: reps.slice(0, Math.ceil(n/2)).map(r => Math.max(lo, r - 1)), kind:"deload"}); continue; }
    const rir = effRir(ex, ph);
    if (reps.every(r => r >= hi)){
      const j = jumpPlan(ex, u, load, reps, rir);
      if (j.hold){ reps = reps.map(r => Math.min(j.over, r + 1)); out.push({date:d, load, reps:[...reps], kind:"reps"}); continue; }
      load = j.load; reps = reps.map(() => j.target); out.push({date:d, load, reps:[...reps], kind:"jump"}); continue;
    }
    reps = reps.map(r => Math.min(hi, r + 1)); out.push({date:d, load, reps:[...reps], kind:"reps"});
  }
  return out;
}
// Claude's weekly review lives at notes/<Monday of the reviewed week>. Its overrides ("<day>:<key>") replace the
// engine's call for the following week only; the engine's own call stays available as rec.engine.
function noteFor(mon){ const n = S.notes[mon]; return n && typeof n==="object" ? n : null; }
function recommend(ex, day, asOf){
  const rec = engineRecommend(ex, day, asOf);
  const note = noteFor(addDays(mondayIso(asOf), -7));
  const o = note && note.overrides && typeof note.overrides==="object" ? note.overrides[day+":"+ex.key] : null;
  if (!o || typeof o!=="object") return rec;
  let load = rec.load;
  const v = Number(o.load);
  if (o.load!=null && o.load!=="" && isFinite(v) && v>=0){
    const ou = o.unit==="lb" ? "lb" : "kg";
    load = ou===rec.unit ? v : Math.round(toU(fromU(v, ou), rec.unit)*2)/2;
  }
  const sets = Number(o.sets)>0 ? Math.min(10, Math.round(Number(o.sets))) : rec.sets;
  return {...rec, status:"coach", load, sets, reps: o.reps ? String(o.reps) : rec.reps,
    why: "Claude: " + String(o.why || "ajustado en la revisión de la semana pasada"), engine: rec};
}

function weekTotals(mon){
  const end = addDays(mon,7); let n=0, sets=0, vol=0;
  S.sessions.forEach(s => { if (s.date>=mon && s.date<end){ n++; sets += s.totals?.sets||0; vol += s.totals?.volume||0; } });
  return {n,sets,vol};
}
function plannedSets(){ let t=0; (S.plan?.days||[]).forEach(d=>d.exercises.forEach(e=>{ t+=Number(e.sets||0); })); return t; }

const letterOf = ex => (ex?.ss||"").replace(/\d/g,"");
function mmss(sec){ sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec/3600), m = Math.floor(sec%3600/60), s = sec%60; return (h ? h+":"+pad(m) : m) + ":" + pad(s); }
function targetReps(rec, j){ const parts = String(rec.reps).split("·"); return parts.length > 1 ? parts[Math.min(j, parts.length-1)] : String(rec.reps); }
function prevExposure(key, day, before){ return exposures(key, day, before)[0] || exposures(key, null, before)[0] || null; }

// All-time bests for one exercise from sessions strictly before `before` (all sessions when null). Loads in kg.
function recordsFor(key, before){
  const R = {e1:0, e1Date:null, w:0, wr:0, wDate:null, reps:0, repsDate:null, sessReps:0, n:0};
  for (const s of S.sessions){
    if (before && s.date >= before) continue;
    const en = (s.entries||[]).find(e => e.key===key); if (!en) continue;
    const done = (en.sets||[]).filter(x => x.done && Number(x.r)>0); if (!done.length) continue;
    R.n++; let tot = 0;
    done.forEach(x => {
      const w = Number(x.w)||0, r = Number(x.r); tot += r;
      const e = e1rm(w,r); if (e > R.e1){ R.e1 = e; R.e1Date = s.date; }
      if (w > R.w || (w===R.w && w>0 && r > R.wr)){ R.w = w; R.wr = r; R.wDate = s.date; }
      if (r > R.reps){ R.reps = r; R.repsDate = s.date; }
    });
    if (tot > R.sessReps) R.sessReps = tot;
  }
  return R;
}

// Sessions until the next load jump, read off the projected path.
function nextIncreaseTxt(ex, day, rec, asOf){
  if (rec.status==="increase") return isBW(ex) ? "Progresión desbloqueada hoy" : `Sube la carga hoy: reinicia en ${targetReps(rec,0)} reps`;
  if (isBW(ex) || !["hold","coach","reduce","reset","estimate"].includes(rec.status)) return "";
  const path = progressionPath(ex, day, rec, asOf, 12);
  const k = path.findIndex((p,i) => i>0 && p.kind==="jump");
  if (k < 0) return "";
  const j = path[k], u = rec.unit;
  return `≈${k} ${k>1?"sesiones":"sesión"} para el siguiente salto: ${fmtU(j.load,u)} ${u} × ${j.reps[0]}`;
}

// Session time, calibrated on logged sessions: 10 min warm-up + 3 min per exercise + 2.9 min per set,
// with unilateral sets (one side, then the other) counting 1.7 sets.
function estMinutes(exs, recs){
  let sets = 0, uni = 0;
  exs.forEach((ex,i) => { const n = recs ? recs[i].sets : (Number(ex.sets)||0); sets += n; if (ex.uni) uni += n; });
  return Math.round((10 + 3*exs.length + 2.9*(sets + 0.7*uni))/5)*5;
}
const hm = m => m >= 60 ? `${Math.floor(m/60)} h ${pad(m%60)}` : `${m} min`;
// Duration in minutes of a saved session: stored durationMin, else from its timestamps when plausible.
function durationOf(s){
  if (Number(s?.durationMin) > 0) return Number(s.durationMin);
  const d = (s?.startedAt && s?.finishedAt) ? Math.round((Date.parse(s.finishedAt)-Date.parse(s.startedAt))/60000) : null;
  return d!=null && d>=10 && d<=300 ? d : null;
}
function lastSameDay(date, dayId){ return S.sessions.find(s => s.day===dayId && s.date < date) || null; }

const STALE_MS = 5*3600*1000;

function reviewRecs(mon){
  const asOf = addDays(mon,7); const out = [];
  (S.plan?.days||[]).forEach(d => d.exercises.forEach(pex => { const ex = resolveEx(pex); out.push({day:d, ex, rec: recommend(ex, d.id, asOf)}); }));
  return out;
}
function muscleSets(mon){
  const end = addDays(mon,7), done = {}, plan = {}; MUSCLES.forEach(m => { done[m]=0; plan[m]=0; });
  const addTo = (obj, ex, n) => { const [pm, sm] = musclesOf(ex); pm.forEach(m => { if (m in obj) obj[m] += n; }); sm.forEach(m => { if (m in obj) obj[m] += n*0.5; }); };
  (S.plan?.days||[]).forEach(d => d.exercises.forEach(ex => addTo(plan, ex, Number(ex.sets)||0)));
  S.sessions.forEach(s => {
    if (s.date < mon || s.date >= end) return;
    const d = planDay(s.day);
    (s.entries||[]).forEach(en => {
      const ex = findEx(s.day, en.key) || allExercises().find(e => e.key===en.key) || {key:en.key, group:""};
      const n = (en.sets||[]).filter(x => x.done && Number(x.r)>0).length; if (n) addTo(done, ex, n);
    });
  });
  return {done, plan};
}

function weekList(){
  const first = firstWeek(), cur = thisMonday(); const out = [];
  for (let m = first; m <= cur; m = addDays(m,7)) out.push(m);
  return out.length ? out : [cur];
}

/* ---------- progress ---------- */
function historyFor(key){
  const out=[], u=uOf(key);
  [...S.sessions].reverse().forEach(s => {
    const en = (s.entries||[]).find(e => e.key===key); if (!en) return;
    const done = en.sets.filter(x => x.done && x.r>0); if (!done.length) return;
    out.push({date:s.date, day:s.day,
      best: toU(Math.max(...done.map(x => e1rm(x.w,x.r))), u),
      top: toU(Math.max(...done.map(x => x.w||0)), u),
      vol: toU(done.reduce((a,x)=>a+(x.w||0)*x.r,0), u),
      reps: done.reduce((a,x)=>a+Number(x.r),0), maxReps: Math.max(...done.map(x=>Number(x.r))), sets:done});
  });
  return out;
}
// Best session of each calendar week. Monday (heavy) and Friday (lighter by design) differ on purpose,
// so trends and changes compare week to week rather than session to session.
function weeklyBests(pts, key){
  const m = new Map();
  pts.forEach(p => { const w = mondayIso(p.date); const c = m.get(w); if (!c || p[key] > c[key]) m.set(w, p); });
  return [...m.values()].sort((a,b) => a.date < b.date ? -1 : 1);
}
// Least-squares trend over the last 8 weekly bests (needs 3+); slope in metric units per day.
function trendOf(pts, key){
  const P = weeklyBests(pts, key).filter(p => p[key] > 0).slice(-8); if (P.length < 3) return null;
  const d0 = parseIso(P[0].date).getTime();
  const xs = P.map(p => (parseIso(p.date).getTime()-d0)/DAY_MS), ys = P.map(p => p[key]);
  const mx = xs.reduce((a,b)=>a+b,0)/xs.length, my = ys.reduce((a,b)=>a+b,0)/ys.length;
  let sxx = 0, sxy = 0; xs.forEach((x,i) => { sxx += (x-mx)**2; sxy += (x-mx)*(ys[i]-my); });
  if (!sxx) return null;
  return {slope: sxy/sxx, n: P.length};
}
function projHorizon(lastDate){
  const mon = thisMonday(), ph = phaseOf(mon);
  let end = addDays(mon, (5 - ph.week)*7 + 6), which = "este ciclo";
  if (ph.week >= 5 || (parseIso(end) - parseIso(todayIso()))/DAY_MS < 14){ end = addDays(mon, (5 - ph.week + CYCLE)*7 + 6); which = "el siguiente ciclo"; }
  return {days: Math.max(7, Math.round((parseIso(end) - parseIso(lastDate))/DAY_MS)), endIso: end, which};
}

/* ---------- pauses (v11.4) ----------
   settings.pauses: [{from, until, note?}]. No training from `from` until the day before `until` (the return day).
   Paused slots are neither due nor missed. A pause of 14+ days restarts the 6-week cycle with adaptation, and the
   first session back of each exercise repeats its last load instead of progressing. Past pauses stay as history. */
const LONG_PAUSE = 14;
function pauses(){ const p = S.settings?.pauses; return Array.isArray(p) ? p.filter(x => x && x.from && x.until && x.from < x.until) : []; }
function pauseAt(date){ return pauses().find(p => date >= p.from && date < p.until) || null; }
function pauseDays(p){ return Math.round((parseIso(p.until) - parseIso(p.from))/DAY_MS); }
function pausedWeek(mon){ const end = addDays(mon,7); return pauses().some(p => p.from < end && p.until > mon); }
// The cycle restarts on the return week's Monday when the return is Mon–Wed, else on the following Monday
// (the days of the return week before it count as adaptation too).
function restartOf(p){ const wd = parseIso(p.until).getDay(); return wd>=1 && wd<=3 ? mondayIso(p.until) : addDays(mondayIso(p.until),7); }
// The next pending, unpaused session across the plan: {day, d, date}.
function nextSlot(){ let best = null; (S.plan?.days||[]).forEach(d => { const date = nextDateFor(d.id); if (!best || date < best.date) best = {day:d.id, d, date}; }); return best; }

/* ---------- schedule (v11.3) ----------
   The plan fixes each day's weekday (A Mon, B Wed, C Fri). settings.moves can shift ONE week's slot to another
   day of that same week, keyed by the planned slot: {"2026-12-02_B": "2026-12-03"}. The plan never changes. */
function plannedDate(day, mon){ return addDays(mon, (DAY_WEEKDAY[day]||1)-1); }
function slotKey(day, mon){ return plannedDate(day, mon)+"_"+day; }
function scheduledDate(day, mon){ const m = S.settings?.moves?.[slotKey(day, mon)]; return m && mondayIso(m)===mon ? m : plannedDate(day, mon); }
// This week's slots in date order: {day, d, planned, date, moved, session}. A saved session pins its slot to its date.
function weekSchedule(mon){
  const end = addDays(mon,7);
  return (S.plan?.days||[]).map(d => {
    const planned = plannedDate(d.id, mon);
    const session = S.sessions.find(s => s.day===d.id && s.date>=mon && s.date<end) || null;
    const date = session ? session.date : scheduledDate(d.id, mon);
    return {day:d.id, d, planned, date, moved: date!==planned, session, paused: !session && !!pauseAt(date)};
  }).sort((a,b) => a.date<b.date ? -1 : a.date>b.date ? 1 : 0);
}
// The plan day still pending on a date, if any.
function dayOn(date){ const x = weekSchedule(mondayIso(date)).find(s => s.date===date && !s.session && !s.paused); return x ? x.d : null; }
function nearestDateFor(day){ return weekSchedule(thisMonday()).find(s => s.day===day)?.date || plannedDate(day, thisMonday()); }
// Next date this training day happens, today included (unless it is already logged).
function nextDateFor(day){
  const t = todayIso(); let mon = thisMonday();
  for (let k = 0; k < 104; k++, mon = addDays(mon,7)){ const x = weekSchedule(mon).find(s => s.day===day); if (x && !x.session && !x.paused && x.date>=t) return x.date; }
  return addDays(t,7);
}

const STATUS = {increase:"Subir", hold:"Mantener", reduce:"Bajar", reset:"Reiniciar", deload:"Descarga", estimate:"Estimado", new:"Nuevo", coach:"Claude", return:"Regreso"};

return {S, rirOf, GROUPS, TYPES, DAY_WEEKDAY, KG_PER_LB, ADDED_LOAD, isAdded, CYCLE, DAY_MS, pad, iso, parseIso, mondayOf, mondayIso, addDays, weeksBetween, fmtShort, fmtRange, defaultDay, todayIso, thisMonday, uOf, toU, fromU, fmtU, fmtW, incU, stepU, snap, minAdd, repRange, rirNum, e1rm, isBW, MUSCLES, MUSCLE_MAP, musclesOf, hasVar, lastVariant, resolveEx, ownsKey, findEx, allExercises, bodyKg, sessionId, planDay, dayLabel, exposures, perf, sameLoad, improved, declined, firstWeek, phaseOf, MAX_JUMP, OVERSHOOT, loadFor, repsAt, effRir, minNext, jumpPlan, uniform, repTxt, engineRecommend, progressionPath, noteFor, recommend, STATUS, weekTotals, plannedSets, letterOf, mmss, targetReps, prevExposure, recordsFor, nextIncreaseTxt, estMinutes, hm, durationOf, lastSameDay, STALE_MS, reviewRecs, muscleSets, weekList, historyFor, weeklyBests, trendOf, projHorizon, nearestDateFor, nextDateFor, plannedDate, slotKey, scheduledDate, weekSchedule, dayOn, LONG_PAUSE, pauses, pauseAt, pauseDays, pausedWeek, restartOf, nextSlot};
}
