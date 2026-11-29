import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { EXERCISES, MI, libEntry } from "../engine/library.js";
import { RIG } from "../engine/figures.js";
import { E, S, useApp } from "../lib/store";
import { go, useUI } from "../lib/session";
import { dayName, GROUP_ES, loadTxt, repsTxt, shortDate, TYPE_ES } from "../lib/fmt";
import { Figure, Icon, Sheet } from "../components/ui";

const GroupIcon = ({ g }: { g: string }) => <svg className="ic" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: MI[g] || "" }} />;

// Prescriptions per training day, from the live plan (not a static copy).
function rxFor(key: string) {
  const out: { day: any; ex: any }[] = [];
  (S.plan?.days || []).forEach((d: any) => d.exercises.forEach((e: any) => {
    const lk = libEntry(e.key)?.key;
    const vk = E.hasVar(e) ? e.variants.map((v: any) => libEntry(v.key)?.key) : [];
    if (lk === key || vk.includes(key)) out.push({ day: d, ex: e });
  }));
  return out;
}
const planKeyFor = (libKey: string) => {
  for (const ex of E.allExercises()) if (libEntry(ex.key)?.key === libKey) return ex.key;
  return libKey;
};

export function Library() {
  useApp((s) => s.rev);
  const libKey = useUI((s) => s.libKey);
  const [group, setGroup] = useState("all");
  const [type, setType] = useState("all");
  const [day, setDay] = useState("all");
  const [q, setQ] = useState("");
  const days = S.plan?.days || [];
  const groups = useMemo(() => [...new Set(EXERCISES.map((e: any) => e.group))] as string[], []);
  const list = EXERCISES.filter((e: any) =>
    (group === "all" || e.group === group) && (type === "all" || e.type === type) &&
    (day === "all" || rxFor(e.key).some((r) => r.day.id === day)) &&
    (!q || (e.name + " " + e.muscles + " " + (GROUP_ES[e.group] || "")).toLowerCase().includes(q.toLowerCase())));
  const openKey = libKey ? libEntry(libKey)?.key || null : null;

  return (
    <div className="screen">
      <input className="input" type="search" id="lib-search" placeholder="Buscar ejercicio o músculo" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar en la biblioteca" />
      <div className="filters" style={{ marginTop: 10 }} role="group" aria-label="Grupo muscular">
        <button className="fchip press" aria-pressed={group === "all"} onClick={() => setGroup("all")}>Todos</button>
        {groups.map((g) => <button key={g} className="fchip press" aria-pressed={group === g} onClick={() => setGroup(g)}><GroupIcon g={g} />{GROUP_ES[g] || g}</button>)}
      </div>
      <div className="filters" role="group" aria-label="Tipo y día">
        {[["all", "Todo tipo"], ["Compound", "Compuesto"], ["Isolation", "Aislamiento"]].map(([v, l]) => <button key={v} className="fchip press" aria-pressed={type === v} onClick={() => setType(v)}>{l}</button>)}
        <span style={{ width: 8, flex: "none" }} />
        {[["all", "Todos los días"], ...days.map((d: any) => [d.id, dayName(d)])].map(([v, l]: any) => <button key={v} className="fchip press" aria-pressed={day === v} onClick={() => setDay(v)}>{l}</button>)}
      </div>
      <div className="sec">{list.length} {list.length === 1 ? "ejercicio" : "ejercicios"}</div>
      {list.length ? (
        <div className="lgrid">
          {list.map((e: any) => <LibCard key={e.key} e={e} onOpen={() => useUI.setState({ libKey: e.key })} />)}
        </div>
      ) : <div className="empty">Ningún ejercicio coincide con estos filtros.</div>}
      <Detail k={openKey} list={list} onClose={() => useUI.setState({ libKey: null })} onNav={(k) => useUI.setState({ libKey: k })} />
    </div>
  );
}

function LibCard({ e, onOpen }: { e: any; onOpen: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [vis, setVis] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([en]) => setVis(en.isIntersecting), { rootMargin: "40px" });
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  const rx = rxFor(e.key);
  return (
    <button ref={ref} className="lcard press" onClick={onOpen} aria-label={`${e.name}: ver técnica`}>
      <span className="figbox"><Figure k={e.key} animate={vis} fit="icon" /></span>
      <b>{e.name}</b>
      <span className="m"><span><GroupIcon g={e.group} />{GROUP_ES[e.group]}</span><span>{TYPE_ES[e.type]}</span></span>
      <span className="m num">{rx.map((r) => <span key={r.day.id} className="chip" style={{ height: 22 }}>{dayName(r.day).slice(0, 3)} {r.ex.sets}×{r.ex.reps}</span>)}</span>
    </button>
  );
}

const easeC = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * x);
function phaseAt(p: any, time: number) {
  const conc = p.ecc === "BA", L = p.labels || null;
  const ph = [
    { d: conc ? p.c : p.e, l: L ? L[0] : conc ? "Concéntrica" : "Excéntrica" },
    { d: p.hB, l: L ? L[1] : "Pausa" },
    { d: conc ? p.e : p.c, l: L ? L[2] : conc ? "Excéntrica" : "Concéntrica" },
    { d: p.hA, l: L ? L[3] : "Pausa" },
  ];
  const total = ph.reduce((a, x) => a + x.d, 0);
  let t = time % total;
  for (const x of ph) { if (t <= x.d) return { label: x.l, k: x.d ? t / x.d : 1, dur: x.d }; t -= x.d; }
  return { label: "", k: 0, dur: 0 };
}

export function Detail({ k, list, onClose, onNav }: { k: string | null; list: any[]; onClose: () => void; onNav?: (key: string) => void }) {
  const e = k ? EXERCISES.find((x: any) => x.key === k) : null;
  const [playing, setPlaying] = useState(true);
  const [slow, setSlow] = useState(false);
  const phRef = useRef<HTMLSpanElement>(null), barRef = useRef<HTMLElement>(null);
  const close = onClose;
  const i = e ? list.findIndex((x) => x.key === e.key) : -1;
  const pose = e ? RIG.POSES[e.key] : null;
  const onPhase = (clock: number) => {
    if (!pose) return;
    const s = phaseAt(pose, clock);
    if (phRef.current) phRef.current.textContent = `${s.label} · ${String(s.dur.toFixed(1)).replace(".0", "")} s`;
    if (barRef.current) barRef.current.style.width = Math.round(easeC(s.k) * 100) + "%";
  };
  let mine = null;
  if (e && S.plan) {
    const pk = planKeyFor(e.key);
    const R = E.recordsFor(pk, null), u = E.uOf(pk), h = E.historyFor(pk);
    const rx = rxFor(e.key);
    mine = (
      <div className="rx" style={{ marginTop: 4 }}>
        {rx.map(({ day, ex }) => {
          const rex = E.resolveEx(ex);
          const nd = E.nextDateFor(day.id); const r = E.recommend(rex, day.id, nd);
          return (
            <div key={day.id}>
              <div className="d">{dayName(day)}{ex.ss ? ` · ${ex.ss}` : ""}</div>
              <div className="s num">{ex.sets} × {ex.reps}</div>
              <div className="n">RIR {ex.rir || "1"}{ex.rest ? ` · ${ex.rest}` : ""}</div>
              <div className="n num" style={{ color: "var(--accent)", marginTop: 4 }}>{shortDate(nd)}: {loadTxt(r, rex)} · {repsTxt(r)}</div>
            </div>
          );
        })}
        {h.length > 0 && (
          <div>
            <div className="d">Tus datos</div>
            <div className="s num">{E.isBW(E.allExercises().find((x: any) => x.key === pk) || {}) ? `${R.reps} reps` : `${E.fmtW(R.e1, u)} ${u}`}</div>
            <div className="n">mejor marca · {h.length} sesiones</div>
            <button className="lnk" onClick={() => { useUI.setState({ progressKey: pk, libKey: null, techKey: null }); go("progreso"); }}>Ver progreso <Icon n="chevR" size="xs" /></button>
          </div>
        )}
      </div>
    );
  }
  return (
    <Sheet open={!!e} onClose={close} title={e ? e.name : "Ejercicio"} full>
      {e && (
        <>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 10 }}>
            <div style={{ flex: 1 }}>
              <h2>{e.name}</h2>
              {e.variant && <div className="lead">{e.variant}</div>}
              <div className="m lead" style={{ display: "flex", gap: 10, marginTop: 4, alignItems: "center" }}><GroupIcon g={e.group} />{GROUP_ES[e.group]} · {TYPE_ES[e.type]}</div>
            </div>
            {onNav && <button className="iconbtn press" aria-label="Anterior" disabled={i <= 0} onClick={() => onNav?.(list[i - 1].key)}><Icon n="chevL" /></button>}
            {onNav && <button className="iconbtn press" aria-label="Siguiente" disabled={i < 0 || i >= list.length - 1} onClick={() => onNav?.(list[i + 1].key)}><Icon n="chevR" /></button>}
          </div>
          <div className="bigfig" data-base-ui-swipe-ignore="">
            <Figure k={e.key} animate playing={playing} speed={slow ? 0.5 : 1} fit="stage" onPhase={onPhase} />
          </div>
          <div className="figbar">
            <div className="ph"><span ref={phRef}>{pose?.view || "Vista lateral"}</span><div className="prog"><i ref={barRef as any} /></div></div>
            <button className="btn sm press" onClick={() => setPlaying(!playing)} aria-pressed={!playing}><Icon n={playing ? "pause" : "play"} size="sm" />{playing ? "Pausar" : "Reproducir"}</button>
            <button className="btn sm press" onClick={() => setSlow(!slow)} aria-pressed={slow}><Icon n="slow" size="sm" />{slow ? "0.5×" : "1×"}</button>
          </div>
          <div className="lead" style={{ fontSize: 13 }}>{e.muscles}</div>
          <section className="blk"><h3>En tu plan</h3>{mine}</section>
          <section className="blk"><h3>Descripción</h3><p>{e.desc}</p></section>
          <section className="blk"><h3>Ejecución</h3><ol>{e.steps.map((s: string, k: number) => <li key={k}>{s}</li>)}</ol></section>
          <section className="blk"><h3>Detalles técnicos</h3><dl className="tech">{e.tech.map(([a, b]: string[]) => <Fragment key={a}><dt>{a}</dt><dd>{b}</dd></Fragment>)}</dl></section>
          <section className="blk"><h3>Tips</h3><ul>{e.tips.map((s: string, k: number) => <li key={k}>{s}</li>)}</ul></section>
          <section className="blk"><h3>Errores comunes</h3><ul>{e.errors.map((s: string, k: number) => <li key={k}>{s}</li>)}</ul></section>
          <section className="blk"><h3>Evidencia</h3>{e.refs.map(([a, f]: string[]) => <div className="ref" key={a}><b>{a}.</b> {f}</div>)}{e.note && <div className="note">{e.note}</div>}</section>
          <button className="btn wide" style={{ marginTop: 16 }} onClick={close}>Cerrar</button>
        </>
      )}
    </Sheet>
  );
}

// Technique sheet opened from Hoy (or search) on top of the current screen.
export function TechniqueOverlay() {
  const k = useUI((s) => s.techKey);
  const key = k ? libEntry(k)?.key || null : null;
  return <Detail k={key} list={[]} onClose={() => useUI.setState({ techKey: null })} />;
}
