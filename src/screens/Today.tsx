import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useMotionValue, useTransform, animate } from "motion/react";
import { NumberField } from "@base-ui/react/number-field";
import { toast } from "sonner";
import { E, S, saveHealth, useApp, type Entry } from "../lib/store";
import {
  addSet, buildEntry, currentDayDate, deleteSession, go, groupIdx, letterOf, livePR, logExs, removeSet, setDate, setDay,
  setExUnit, setField, setLoadAll, setReadiness, setVariant, toggleDone, toggleOpen, useUI,
} from "../lib/session";
import { BARBELL, dayName, wdName, focusName, loadTxt, platesPerSide, readinessExtra, repsTxt, rirPlus, shortDate, statusClass, statusLabel, warmup } from "../lib/fmt";
import { Figure, Icon, Num, Seg, Sheet, haptic } from "../components/ui";

/* ---------- the session view model, shared with the save bar ---------- */
export function useSession() {
  const rev = useApp((s) => s.rev);
  const drafts = useApp((s) => s.drafts);
  const plan = useApp((s) => s.plan);
  const uiDay = useUI((s) => s.day), uiDate = useUI((s) => s.date);
  return useMemo(() => {
    if (!plan) return null;
    const { day, date } = currentDayDate();
    const b = buildEntry(day, date);
    if (!b) return null;
    const { entry, dirty, saved } = b;
    const exs = logExs(day, entry);
    const recs = exs.map((ex: any) => E.recommend(ex, day, date));
    const ph = E.phaseOf(E.mondayIso(date));
    let total = 0, done = 0, vol = 0;
    entry.entries.forEach((en) => en.sets.forEach((s) => { total++; if (s.done) { done++; vol += (Number(s.w) || 0) * (Number(s.r) || 0); } }));
    const prs = exs.reduce((a: number, _: any, i: number) => a + (livePR(exs, entry, date, i) ? 1 : 0), 0);
    return { day, date, entry, dirty, saved, exs, recs, ph, total, done, vol, prs, dayP: E.planDay(day) };
  }, [rev, drafts, plan, uiDay, uiDate]);
}
export type SessionVM = NonNullable<ReturnType<typeof useSession>>;

/* ---------- screen ---------- */
export function Today() {
  const vm = useSession();
  const prefs = useApp((s) => s.prefs);
  const notes = useApp((s) => s.notes);
  const [prFlash, setPrFlash] = useState<{ i: number; t: number } | null>(null);
  if (!vm) return <EmptyPlan />;
  const { day, date, entry, dirty, saved, exs, recs, ph, dayP } = vm;
  const health = S.health?.[date];
  const extra = readinessExtra(entry.readiness, health);
  const planDays = S.plan.days;
  const estMin = E.estMinutes(exs, recs);
  const ups = recs.filter((r: any) => r.status === "increase").length;
  const prevMon = E.addDays(E.thisMonday(), -7);
  const slot = E.weekSchedule(E.mondayIso(date)).find((x: any) => x.day === day && x.date === date);
  let seen = "";
  try { seen = localStorage.getItem("noteSeen") || ""; } catch {}
  const hasNote = !!notes[prevMon] && seen < prevMon;

  const onToggle = (i: number, j: number) => {
    const r = toggleDone(i, j);
    if (r.done) {
      haptic(12);
      if (r.pr) {
        haptic([18, 60, 18]);
        setPrFlash({ i, t: Date.now() });
        toast("Nuevo récord", { description: r.pr, icon: <Icon n="spark" size="sm" />, duration: 4000 });
      }
      if (r.next && r.next.i !== i) {
        requestAnimationFrame(() => {
          const el = document.getElementById("xh-" + r.next!.i);
          if (!el) return;
          const b = el.getBoundingClientRect();
          if (b.top < 80 || b.bottom > innerHeight - 170) el.scrollIntoView({ block: "center", behavior: "smooth" });
        });
      }
    }
  };

  // Consecutive exercises sharing a superset letter sit in one tinted block.
  const blocks: number[][] = [];
  for (let k = 0; k < exs.length; ) { const g = groupIdx(exs, k); blocks.push(g); k = g[g.length - 1] + 1; }

  return (
    <div className="screen">
      <div style={{ display: "flex", gap: 8, alignItems: "stretch" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Seg label="Día" tall value={day} onChange={setDay}
            options={planDays.map((d: any) => ({ v: d.id, label: <><span>{d.id} · {(w => w.charAt(0).toUpperCase() + w.slice(1))(wdName(E.nearestDateFor(d.id), true).slice(0, 3))}</span><small>{focusName(d)}</small></> }))} />
        </div>
        <label className="datechip press" title="Fecha de la sesión">
          <Icon n="cal" size="sm" />
          <span className="num">{shortDate(date)}</span>
          <input type="date" id="session-date" value={date} aria-label="Fecha de la sesión" onChange={(e) => {
            const v = e.target.value; if (!v) return;
            const mv = setDate(v);
            if (mv) toast(`${mv.day} pasa al ${wdName(mv.to).toLowerCase()} ${E.parseIso(mv.to).getDate()}`, { description: "Solo esta semana · el plan no cambia" });
          }} />
        </label>
      </div>

      {E.pauseAt(date) && !saved && (
        <button className="movedline press" onClick={() => go("ajustes")}>
          <span>En pausa hasta el {wdName(E.pauseAt(date).until).toLowerCase()} {E.parseIso(E.pauseAt(date).until).getDate()} · puedes registrar igual</span>
          <span className="faint">Pausa</span>
        </button>
      )}
      {slot?.moved && !saved && (
        <button className="movedline press" onClick={() => useUI.setState({ sched: true })}>
          <span>Movida del {wdName(slot.planned).toLowerCase()} {E.parseIso(slot.planned).getDate()} · el plan no cambia</span>
          <span className="faint">Reprogramar</span>
        </button>
      )}
      {hasNote && !dirty && (
        <button className="card pad press" style={{ width: "100%", textAlign: "left", marginTop: 10, display: "flex", gap: 12, alignItems: "center" }} onClick={() => go("semana")}>
          <Icon n="note" />
          <span style={{ flex: 1 }}><b style={{ fontWeight: 560 }}>Revisión de Claude lista</b><br /><span className="lead">{notes[prevMon].headline || "Semana del " + shortDate(prevMon)}</span></span>
          <Icon n="chevR" />
        </button>
      )}
      {ph.deload && <div className="alert" style={{ marginTop: 10 }}><span><b>Semana de descarga.</b> La mitad de las series con las mismas cargas, a 3–4 reps del fallo.</span></div>}

      {saved && !dirty ? <Summary vm={vm} /> : prefs.readiness && !ph.deload && <Readiness entry={entry} done={vm.done > 0} date={date} />}

      <div className="sec">
        <span className="grow">{exs.length} ejercicios · {vm.total} series</span>
        {!vm.done && <span>~{E.hm(estMin)}{ups ? ` · ${ups} ↑` : ""}</span>}
      </div>

      {blocks.map((g) => {
        const items = g.map((i) => (
          <ExerciseCard key={entry.entries[i].key + i} i={i} vm={vm} extra={extra} onToggle={onToggle} pr={prFlash?.i === i ? prFlash.t : 0} />
        ));
        return g.length > 1 ? (
          <div className="grp" key={"g" + g[0]} role="group" aria-label={(g.length > 2 ? "Triserie " : "Superserie ") + letterOf(exs[g[0]])}>
            <div className="grp-l">{g.length > 2 ? "Triserie" : "Superserie"} {letterOf(exs[g[0]])}</div>
            {items}
          </div>
        ) : items;
      })}
      <WhySheet vm={vm} />
      <div className="note" style={{ textAlign: "center", margin: "16px 0" }}>Desliza una serie a la derecha para completarla.</div>
    </div>
  );
}

function EmptyPlan() {
  return (
    <div className="screen">
      <div className="card pad" style={{ marginTop: 16 }}>
        <h2 className="h">Sin plan todavía</h2>
        <p className="lead">Importa tu respaldo o conecta tu repositorio de datos en Ajustes para cargar la rutina y el historial.</p>
        <button className="btn primary" onClick={() => go("ajustes")}>Ir a Ajustes</button>
      </div>
    </div>
  );
}

/* ---------- arrival check-in: only suggests extra RIR ---------- */
function Readiness({ entry, done, date }: { entry: Entry; done: boolean; date: string }) {
  const r = entry.readiness || { sleep: 1, energy: 1, pain: 0 };
  const h = useApp((s) => s.health[date]) || {};
  const extra = readinessExtra(entry.readiness, h);
  const [open, setOpen] = useState(!entry.readiness);
  const upd = (k: "sleep" | "energy" | "pain", v: 0 | 1 | 2) => setReadiness({ ...r, [k]: v } as any);
  const num = (k: string, label: string, unit: string, step: number, min: number, max: number) => (
    <label className="hfield" htmlFor={"h-" + k}>
      <span>{label}</span>
      <span className="hin">
        <input id={"h-" + k} className="f num" type="number" inputMode="decimal" step={step} min={min} max={max} defaultValue={(h as any)[k] ?? ""} key={date + k + ((h as any)[k] ?? "")}
          placeholder="–" onBlur={(e) => { const v = e.target.value === "" ? null : Math.max(min, Math.min(max, Number(e.target.value))); if (v !== ((h as any)[k] ?? null)) saveHealth(date, { [k]: v } as any); }} />
        <small>{unit}</small>
      </span>
    </label>
  );
  if (!open || done)
    return (
      <button className="chip press" style={{ marginTop: 10 }} onClick={() => setOpen(true)}>
        <Icon n="bolt" size="xs" />
        {entry.readiness || h.charge != null ? (extra ? `Check-in: RIR +${extra} sugerido` : "Check-in: todo en orden") : "¿Cómo llegas hoy?"}
        {h.charge != null ? <span className="num"> · Charge {h.charge}</span> : null}
      </button>
    );
  return (
    <div className="card pad ready" style={{ marginTop: 10 }}>
      <h3><Icon n="bolt" size="sm" />¿Cómo llegas hoy?</h3>
      <div className="rlist">
        <div className="rrow"><span className="rq">Sueño</span><Seg label="Sueño" value={r.sleep} onChange={(v) => upd("sleep", v as any)} options={[{ v: 0, label: "Mal" }, { v: 1, label: "Normal" }, { v: 2, label: "Bien" }]} /></div>
        <div className="rrow"><span className="rq">Energía</span><Seg label="Energía" value={r.energy} onChange={(v) => upd("energy", v as any)} options={[{ v: 0, label: "Baja" }, { v: 1, label: "Normal" }, { v: 2, label: "Alta" }]} /></div>
        <div className="rrow"><span className="rq">Molestias</span><Seg label="Molestias" value={r.pain} onChange={(v) => upd("pain", v as any)} options={[{ v: 0, label: "Ninguna" }, { v: 1, label: "Leves" }, { v: 2, label: "Sí" }]} /></div>
      </div>
      <div className="rq" style={{ margin: "12px 0 6px" }}>Del reloj (opcional)</div>
      <div className="hgrid">
        {num("charge", "HybridCharge", "/100", 1, 0, 100)}
        {num("sleepH", "Sueño", "h", 0.1, 0, 16)}
        {num("rhr", "FC reposo", "lpm", 1, 25, 120)}
        {num("hrv", "VFC", "ms", 1, 5, 250)}
      </div>
      {extra > 0 && (entry.readiness || h.charge != null || h.sleepH != null) && (
        <div className="rnote"><Icon n="info" size="sm" />Sugerencia: deja {extra} {extra === 1 ? "rep" : "reps"} más en reserva hoy. Las cargas no cambian.</div>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}>
        <button className="btn sm" onClick={() => { if (!entry.readiness) setReadiness(r as any); setOpen(false); }}>Listo</button>
      </div>
    </div>
  );
}

/* ---------- exercise card ---------- */
function ExerciseCard({ i, vm, extra, onToggle, pr }: { i: number; vm: SessionVM; extra: number; onToggle: (i: number, j: number) => void; pr: number }) {
  const open = useUI((s) => s.open.includes(i));
  const prefs = useApp((s) => s.prefs);
  const { day, date, entry, exs, recs, ph } = vm;
  const ex = exs[i], rec = recs[i], en = entry.entries[i];
  const u = rec.unit, bw = E.isBW(ex), added = E.isAdded(ex);
  const doneN = en.sets.filter((s) => s.done).length, tot = en.sets.length;
  const pex = E.planDay(day).exercises[i];
  const locked = en.sets.some((s) => s.done);
  const pe = E.prevExposure(ex.key, day, date);
  const live = livePR(exs, entry, date, i);
  const [flash, setFlash] = useState(0);
  useEffect(() => { if (pr) { setFlash(pr); const t = setTimeout(() => setFlash(0), 2200); return () => clearTimeout(t); } }, [pr]);

  const firstUndone = en.sets.find((s) => !s.done) || en.sets[en.sets.length - 1];
  const curKg = firstUndone && firstUndone.w !== "" ? Number(firstUndone.w) : rec.load != null ? E.fromU(rec.load, u) : null;
  const cur = curKg == null ? null : Math.round(E.toU(curKg, u) * 100) / 100;
  const inc = E.stepU(ex, u);
  const rirT = ph.deload ? "3–4" : ex.rir ? rirPlus(ex.rir, (ph.adapt ? 1 : 0)) : "1";
  const rirShow = extra ? `${rirT} → ${rirPlus(rirT, extra)}` : rirT;
  const next = E.nextIncreaseTxt(ex, day, rec, date);
  const R = E.recordsFor(ex.key, date);
  const doneSets = en.sets.filter((s) => s.done && Number(s.r) > 0);
  const today = doneSets.length && !bw ? Math.max(...doneSets.map((s) => E.e1rm(Number(s.w) || 0, Number(s.r)))) : 0;
  const plates = !bw && cur != null && BARBELL.has(ex.key) ? platesPerSide(cur, u) : null;
  const wu = !bw && !added && prefs.warmup && ex.type === "Compound" && cur && cur > 0 && doneN === 0 && !ph.deload ? warmup(cur, u, inc) : null;

  return (
    <div className={"card" + (open ? " open" : "") + (doneN === tot && tot ? " done" : "") + (flash ? " pr" : "")} key={flash || undefined}>
      {flash ? <span className="sheen" /> : null}
      <button className="exh" id={"xh-" + i} aria-expanded={open} aria-controls={"xb-" + i} onClick={() => toggleOpen(exs, i)}>
        <span className="xicon"><Figure k={ex.key} animate={open} /></span>
        <span className="exn">
          <b>{ex.ss ? <span className="ss">{ex.ss}</span> : null}{ex.name}</b>
          <span className="sub num">
            <span>{bw ? `${repsTxt(rec)} reps` : `${loadTxt(rec, ex)} × ${String(rec.reps).includes("·") ? rec.reps : rec.reps}`}</span>
            {live ? <span className="pill up"><Icon n="spark" size="xs" />Récord</span> : null}
          </span>
        </span>
        <span className={"pill " + statusClass(rec.status)}>{statusLabel(rec.status)}</span>
        <span className={"cnt num" + (doneN === tot && tot ? " full" : "")}>{doneN}/{tot}</span>
        <span className="chev"><Icon n="chev" /></span>
      </button>
      <div className="exb" id={"xb-" + i} role="region" aria-labelledby={"xh-" + i}>
        <div>
          {open && (
            <div className="inner">
              {E.hasVar(pex) && (
                <div className="vrow">
                  <Seg label="Variante" value={ex.key} onChange={(v) => setVariant(i, v)}
                    options={pex.variants.map((v: any) => ({ v: v.key, label: v.label }))} />
                  {locked ? <span>Fija al completar una serie</span> : null}
                </div>
              )}
              {!bw ? (
                <LoadField value={cur} unit={u} step={inc} added={added} onChange={(v) => setLoadAll(i, v)} onUnit={() => setExUnit(ex.key, u === "kg" ? "lb" : "kg")} />
              ) : (
                <div className="load"><div className="big num">{repsTxt(rec)}<span className="u">reps · peso corporal</span></div></div>
              )}
              <div className="meta">
                <div className="mrow">
                  <button className="lnk" onClick={() => useUI.setState({ why: i })}><Icon n="info" size="sm" />¿Por qué {bw ? "estas reps" : loadTxt(rec, ex)}?</button>
                  {next ? <span style={{ marginLeft: "auto" }} className="num">{next.replace("para el siguiente salto", "al salto")}</span> : null}
                </div>
                {plates && plates.plates.length > 0 && (
                  <div className="mrow">
                    <Icon n="dumb" size="sm" />
                    <span>Barra {plates.bar} + <b style={{ color: "var(--ink)", fontWeight: 560 }}>{plates.plates.join(" + ")}</b> por lado{plates.rest ? ` (+${plates.rest})` : ""}</span>
                    <span className="plates" aria-hidden="true"><span className="bar" />{plates.plates.map((p, k) => <i key={k} style={{ height: 8 + Math.min(p, 25) * 0.7 }} />)}</span>
                  </div>
                )}
                {wu && wu.length > 0 && (
                  <div className="wu"><Icon n="flame" size="sm" /><span>Calentamiento <b className="num">{wu.map(([w, r]) => `${E.fmtU(w, u)}×${r}`).join(" · ")}</b></span></div>
                )}
              </div>
              <div className="stat num">
                {bw ? (
                  <><span>Total <b>{doneSets.reduce((a, s) => a + Number(s.r), 0)}</b> reps</span>{R.reps ? <span>Mejor serie <b>{R.reps}</b></span> : null}</>
                ) : (
                  <>{today ? <span>e1RM hoy <b>{E.fmtW(today, u)} {u}</b></span> : null}{R.e1 ? <span>Récord <b>{E.fmtW(R.e1, u)} {u}</b></span> : <span>Tus primeras series fijan la base de récords</span>}</>
                )}
                <span>RIR <b>{rirShow}</b></span>
                {ex.rest ? <span>Descanso <b>{ex.rest}</b></span> : null}
              </div>
              <div className={"sets" + (bw ? " bw" : "") + (prefs.rir ? "" : " norir")}>
                <div className="sh">
                  <span>#</span><span>Anterior</span>
                  {!bw && <span className="c">{added ? `+${u}` : u}</span>}
                  <span className="c">Reps</span>
                  {prefs.rir && <span className="c">RIR</span>}
                  <span />
                </div>
                {en.sets.map((s, j) => (
                  <SetRowView key={j} i={i} j={j} s={s} bw={bw} u={u} rec={rec} prev={pe?.sets[j]} rirOn={prefs.rir} rirT={rirPlus(String(rirT), extra)} isPR={live?.j === j} onToggle={onToggle} name={ex.name} />
                ))}
              </div>
              <div className="xact">
                <button className="btn sm press" onClick={() => addSet(i)}><Icon n="plus" size="sm" />Serie</button>
                {en.sets.length > 1 && <button className="btn sm press" onClick={() => removeSet(i)}><Icon n="minus" size="sm" />Quitar última</button>}
                <button className="btn sm ghost press" style={{ marginLeft: "auto" }} onClick={() => useUI.setState({ techKey: ex.key })}><Icon n="book" size="sm" />Técnica</button>
              </div>
              {ex.note ? <div className="note" style={{ marginTop: 8 }}>{ex.note}</div> : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* Big load with ± and a horizontal scrub area (Base UI NumberField). */
function LoadField({ value, unit, step, added, onChange, onUnit }: { value: number | null; unit: string; step: number; added: boolean; onChange: (v: number) => void; onUnit: () => void }) {
  return (
    <NumberField.Root value={value} min={0} step={step} smallStep={step} largeStep={step * 4} snapOnStep onValueChange={(v) => v != null && onChange(v)} className="load">
      <NumberField.ScrubArea pixelSensitivity={8} className="big num" aria-label="Arrastra para ajustar la carga">
        <span>{value == null ? "—" : <Num value={value} decimals={2} prefix={added ? "+" : ""} />}</span>
        <NumberField.Input className="sr-only" aria-label={`Carga en ${unit}`} style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none" }} />
      </NumberField.ScrubArea>
      <button className="unit press" onClick={onUnit} aria-label={`Cambiar unidad (ahora ${unit})`}>{unit}</button>
      <div className="step">
        <NumberField.Decrement className="press" aria-label="Bajar carga"><Icon n="minus" /></NumberField.Decrement>
        <NumberField.Increment className="press" aria-label="Subir carga"><Icon n="plus" /></NumberField.Increment>
      </div>
    </NumberField.Root>
  );
}

/* One set: swipe right to complete (track 1:1, release by distance or velocity). */
function SetRowView({ i, j, s, bw, u, rec, prev, rirOn, rirT, isPR, onToggle, name }: any) {
  const x = useMotionValue(0);
  const under = useTransform(x, [0, 90], [0, 1]);
  const ref = useRef<HTMLDivElement>(null);
  const wVal = s.w === "" || s.w == null ? "" : E.fmtU(E.toU(Number(s.w), u), u);
  const target = E.targetReps(rec, j);
  const cycleRir = () => {
    const t = Number(String(rirT).match(/\d+/)?.[0] ?? 1);
    const cur = s.rir;
    let nx: number | null;
    if (cur == null) nx = Math.min(5, t); else if (cur === 5) nx = 0; else nx = cur + 1;
    if (cur != null && nx === Math.min(5, t)) nx = null;
    setField(i, j, "rir", nx == null ? "" : String(nx));
    haptic(6);
  };
  return (
    <div className="swipe" ref={ref}>
      <motion.div className="under" style={{ opacity: under }} aria-hidden="true"><Icon n="check" />{s.done ? "Deshacer" : "Completar"}</motion.div>
      <motion.div
        className={"sr" + (s.done ? " done" : "")}
        style={{ x }}
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0, right: 0.85 }}
        dragMomentum={false}
        onDragEnd={(_, info) => {
          const w = ref.current?.offsetWidth || 340;
          if (info.offset.x > w * 0.42 || (info.velocity.x > 500 && info.offset.x > 30)) {
            animate(x, w, { duration: 0.18, ease: [0.23, 1, 0.32, 1] }).then(() => { x.set(0); onToggle(i, j); });
          }
        }}
      >
        <span className="n num">{isPR ? <span className="prd">PR</span> : null}{j + 1}</span>
        <span className="prev num" title="Sesión anterior">{prev ? (bw ? `${prev.r}` : `${E.fmtW(prev.w, u)}×${prev.r}`) : "–"}</span>
        {!bw && (
          <input className="f num" id={`w-${i}-${j}`} type="number" inputMode="decimal" step="any" min={0} value={wVal}
            placeholder={rec.load != null ? E.fmtU(rec.load, u) : ""} aria-label={`${name} serie ${j + 1} ${u}`}
            onChange={(e) => setField(i, j, "w", e.target.value)} onPointerDownCapture={(e) => e.stopPropagation()} />
        )}
        <input className="f num" id={`r-${i}-${j}`} type="number" inputMode="numeric" step={1} min={0} value={s.r ?? ""}
          placeholder={String(target)} aria-label={`${name} serie ${j + 1} reps`}
          onChange={(e) => setField(i, j, "r", e.target.value)} onPointerDownCapture={(e) => e.stopPropagation()} />
        {rirOn && (
          <button className={"rir num press" + (s.rir != null ? " set" : "")} onClick={cycleRir} aria-label={`RIR serie ${j + 1}: ${s.rir ?? "sin registrar"}`} onPointerDownCapture={(e) => e.stopPropagation()}>
            {s.rir != null ? s.rir : <span style={{ fontSize: 11 }}>{rirT}</span>}
          </button>
        )}
        <button className="ok press" onClick={() => onToggle(i, j)} aria-pressed={!!s.done} aria-label={`Completar serie ${j + 1}`} onPointerDownCapture={(e) => e.stopPropagation()}>
          <Icon n="check" />
        </button>
      </motion.div>
    </div>
  );
}

/* ---------- why this load: the engine's reasoning ---------- */
function WhySheet({ vm }: { vm: SessionVM }) {
  const why = useUI((s) => s.why);
  const i = why;
  const ex = i != null ? vm.exs[i] : null;
  const rec = i != null ? vm.recs[i] : null;
  let body = null;
  if (ex && rec) {
    const u = rec.unit, bw = E.isBW(ex), l = rec.last;
    const [lo, hi] = E.repRange(ex.reps);
    const rir = E.effRir(ex, rec.phase);
    const e1 = l && !bw ? Math.max(...l.sets.map((s: any) => E.toU(s.w, u) * (1 + (s.r + (s.q ?? rir)) / 30))) : null;
    const path = !rec.phase.deload ? E.progressionPath(ex, vm.day, rec, vm.date, 6) : [];
    const ph = rec.phase;
    body = (
      <>
        <h2>¿Por qué {bw ? `${repsTxt(rec)} reps` : `${loadTxt(rec, ex)} × ${rec.reps}`}?</h2>
        <div className="sub">{ex.name} · {rec.status === "coach" ? "ajuste de la revisión de Claude" : "doble progresión con reinicio de reps"}</div>
        <div className="steps">
          <div className="stp"><span className="k"><Icon n="cal" size="sm" /></span><span className="l">Última vez<small>{l ? shortDate(l.date) : "sin historial"}</small></span>
            <span className="v num">{l ? (bw ? l.sets.map((s: any) => s.r).join("·") : `${E.fmtW(Math.max(...l.sets.map((s: any) => s.w)), u)} ${u} × ${l.sets.map((s: any) => s.r).join("·")}`) : "—"}</span></div>
          {e1 ? <div className="stp"><span className="k">e1</span><span className="l">Fuerza estimada<small>carga × (1 + (reps + RIR) / 30)</small></span><span className="v num">{E.fmtU(Math.round(e1 * 10) / 10, u)} {u}</span></div> : null}
          <div className="stp"><span className="k"><Icon n="arrow" size="sm" /></span><span className="l">Regla aplicada<small>{rec.why}</small></span><span className="v num">{statusLabel(rec.status)}</span></div>
          {!bw && <div className="stp"><span className="k">%</span><span className="l">Rango y saltos<small>{ex.reps} reps · tope de salto {ex.type === "Compound" ? "10%" : "15%"} · mínimo {E.fmtU(E.incU(ex, u), u)} {u}</small></span><span className="v num">{lo}–{hi}</span></div>}
          <div className="stp"><span className="k">{ph.week}/6</span><span className="l">Ciclo<small>{ph.name}{ph.adapt ? ": RIR +1" : ""}{ph.deload ? ": mitad de series" : ""}</small></span><span className="v num">RIR {rir}</span></div>
          {rec.status === "coach" && rec.engine && <div className="stp"><span className="k">⚙</span><span className="l">El motor habría dicho<small>{rec.engine.why}</small></span><span className="v num">{loadTxt(rec.engine, ex)}</span></div>}
        </div>
        {path.length > 1 && (
          <div className="path" style={{ marginBottom: 16 }} aria-label="Sesiones proyectadas">
            {path.map((p: any, k: number) => (
              <span key={k} className={k === 0 ? "now" : p.kind === "jump" ? "jump" : p.kind === "deload" ? "dl" : ""} title={shortDate(p.date)}>
                {(p.kind === "jump" || k === 0) ? `${E.fmtU(p.load, u)} × ` : ""}{p.reps.join("·")}
              </span>
            ))}
          </div>
        )}
        <button className="btn primary wide" onClick={() => useUI.setState({ why: null })}>Entendido</button>
      </>
    );
  }
  return (
    <Sheet open={why != null} onClose={() => useUI.setState({ why: null })} title="¿Por qué esta carga?">
      {body}
    </Sheet>
  );
}

/* ---------- summary of a saved session ---------- */
function Summary({ vm }: { vm: SessionVM }) {
  const s = vm.saved;
  const [ask, setAsk] = useState(false);
  const dur = E.durationOf(s);
  const prev = E.lastSameDay(s.date, s.day);
  const dv = prev && prev.totals?.volume ? Math.round(((s.totals?.volume || 0) - prev.totals.volume) / prev.totals.volume * 100) : null;
  const planned = vm.dayP ? vm.dayP.exercises.reduce((a: number, e: any) => a + (Number(e.sets) || 0), 0) : 0;
  const prs: string[] = [], better: string[] = []; let compared = 0;
  (s.entries || []).forEach((en: any) => {
    const ex = E.findEx(s.day, en.key) || E.allExercises().find((e: any) => e.key === en.key) || { key: en.key, name: en.name, group: "" };
    const done = (en.sets || []).filter((x: any) => x.done && Number(x.r) > 0); if (!done.length) return;
    const R = E.recordsFor(en.key, s.date), u = E.uOf(en.key);
    if (E.isBW(ex)) { const b = Math.max(...done.map((x: any) => Number(x.r))); if (R.n && b > R.reps) prs.push(`${ex.name}: ${b} reps (antes ${R.reps})`); }
    else { const b = Math.max(...done.map((x: any) => E.e1rm(Number(x.w) || 0, Number(x.r)))); if (R.n && R.e1 > 0 && b > R.e1 * 1.0001) prs.push(`${ex.name}: e1RM ${E.fmtW(b, u)} ${u} (+${E.fmtW(b - R.e1, u)})`); }
    const pe = E.exposures(en.key, s.day, s.date)[0];
    if (pe) { compared++; if (E.improved(E.perf(ex, { sets: done.map((x: any) => ({ w: Number(x.w) || 0, r: Number(x.r) })) }), E.perf(ex, pe))) better.push(ex.name); }
  });
  return (
    <div className="card pad" style={{ marginTop: 10 }}>
      <h2 className="h">Sesión guardada</h2>
      <div className="lead" style={{ marginBottom: 10 }}>{s.dayLabel ? dayName({ label: s.dayLabel }) : ""} · {shortDate(s.date)}</div>
      <div className="tiles">
        <div className="tile"><div className="n num">{dur != null ? E.hm(dur) : "–"}</div><div className="l">Duración</div></div>
        <div className="tile"><div className="n num">{s.totals?.sets || 0}<small> / {planned}</small></div><div className="l">Series</div></div>
        <div className="tile"><div className="n num">{Math.round(E.toU(s.totals?.volume || 0)).toLocaleString("en-US")}<small> {S.unit}</small></div><div className="l">Volumen{dv != null ? ` · ${dv >= 0 ? "+" : ""}${dv}%` : ""}</div></div>
        <div className="tile"><div className="n num">{compared ? <>{better.length}<small> / {compared}</small></> : "–"}</div><div className="l">Superaste la anterior</div></div>
      </div>
      {prs.length > 0 && <><h3 className="h">Récords</h3><ul style={{ margin: 0, paddingLeft: 18, fontSize: 14 }}>{prs.map((p) => <li key={p}>{p}</li>)}</ul></>}
      {dur == null && <div className="note" style={{ marginTop: 8 }}>La duración corre desde la primera serie marcada hasta guardar.</div>}
      <div className="xact" style={{ marginTop: 12 }}>
        <button className="btn sm primary press" onClick={() => useUI.setState({ summaryId: s.id })}><Icon n="chart" size="sm" />Ver resumen</button>
        {!ask ? <button className="btn sm press" onClick={() => setAsk(true)}><Icon n="trash" size="sm" />Borrar sesión</button> : (
          <><span className="lead" style={{ alignSelf: "center" }}>¿Borrar esta sesión?</span>
            <button className="btn sm danger press" onClick={async () => { await deleteSession(); toast("Sesión borrada"); }}>Borrar</button>
            <button className="btn sm press" onClick={() => setAsk(false)}>Conservar</button></>
        )}
      </div>
    </div>
  );
}
