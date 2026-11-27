import { useEffect, useState } from "react";
import { toast } from "sonner";
import { E, S, saveSettings, useApp } from "../lib/store";
import { useUI } from "../lib/session";
import { dayName, focusName, loadTxt, MUSCLE_ES, repsTxt, shortDate, statusClass, statusLabel } from "../lib/fmt";
import { Icon } from "../components/ui";

const range = (mon: string) => `${shortDate(mon)} – ${shortDate(E.addDays(mon, 6))}`;

export function Week() {
  useApp((s) => s.rev);
  if (!S.plan) return <div className="screen"><div className="empty">Sin plan cargado.</div></div>;
  return <WeekBody />;
}

function WeekBody() {
  useApp((s) => s.rev);
  const settings = useApp((s) => s.settings);
  const sel = useUI((s) => s.reviewWeek);
  const [method, setMethod] = useState(false);
  const weeks = E.weekList();
  let mon = sel && weeks.includes(sel) ? sel : null;
  if (!mon) { const cur = E.thisMonday(), prev = E.addDays(cur, -7); mon = weeks.includes(prev) && !E.weekTotals(cur).n ? prev : weeks[weeks.length - 1]; }
  const next = E.addDays(mon, 7), isCurrent = mon === E.thisMonday();
  const noteMon = E.noteFor(mon) ? mon : isCurrent && E.noteFor(E.addDays(mon, -7)) ? E.addDays(mon, -7) : null;
  const ph = E.phaseOf(mon), nph = E.phaseOf(next);
  const wt = E.weekTotals(mon), pt = E.weekTotals(E.addDays(mon, -7));
  const dv = pt.vol && wt.vol ? Math.round(((wt.vol - pt.vol) / pt.vol) * 100) : null;
  const recs = E.reviewRecs(mon);
  const count = (st: string[]) => recs.filter((r: any) => st.includes(r.rec.status)).length;
  const declining = new Set(recs.filter((r: any) => r.rec.declining).map((r: any) => r.ex.key));
  const tracked = new Set(recs.filter((r: any) => E.exposures(r.ex.key, r.day.id, next).length >= 3).map((r: any) => r.ex.key));
  const fatigue = !nph.deload && declining.size >= 2 && declining.size >= 0.3 * Math.max(1, tracked.size);
  const idx = weeks.indexOf(mon);

  useEffect(() => {
    try { if (noteMon && (localStorage.getItem("noteSeen") || "") < noteMon) localStorage.setItem("noteSeen", noteMon); } catch {}
  }, [noteMon]);

  return (
    <div className="screen">
      <div className="card pad">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ flex: 1 }}>
            <h2 className="h">Semana del {range(mon)}{isCurrent ? " · en curso" : ""}</h2>
            <div className="lead">Semana {ph.week} de 6 · {ph.name}{ph.early ? " (anticipada)" : ""}</div>
          </div>
          <button className="iconbtn press" aria-label="Semana anterior" disabled={idx <= 0} onClick={() => useUI.setState({ reviewWeek: weeks[idx - 1] })}><Icon n="chevL" /></button>
          <button className="iconbtn press" aria-label="Semana siguiente" disabled={idx >= weeks.length - 1} onClick={() => useUI.setState({ reviewWeek: weeks[idx + 1] })}><Icon n="chevR" /></button>
        </div>
        <div className="cycle" aria-hidden="true">{Array.from({ length: 6 }, (_, k) => <i key={k} className={k + 1 < ph.week ? "done" : k + 1 === ph.week ? "now" : ""} />)}</div>
        <div className="note" style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}><span>Adaptación</span><span>Acumulación</span><span>Descarga</span></div>
        <div className="tiles">
          <div className="tile"><div className="n num">{wt.n}<small> / 3</small></div><div className="l">Sesiones</div></div>
          <div className="tile"><div className="n num">{wt.sets}<small> / {E.plannedSets()}</small></div><div className="l">Series de trabajo</div></div>
          <div className="tile"><div className="n num">{Math.round(E.toU(wt.vol)).toLocaleString("en-US")}</div><div className="l">Volumen ({S.unit}){dv == null ? "" : ` · ${dv >= 0 ? "+" : ""}${dv}%`}</div></div>
          <div className="tile"><div className="n num">{count(["increase"])}<small> ↑ </small>{count(["hold"])}<small> = </small>{count(["reduce", "reset"])}<small> ↓</small></div><div className="l">Llamadas para la siguiente</div></div>
        </div>
        {fatigue && (
          <div className="alert"><span><b>El rendimiento bajó</b> en las dos últimas sesiones de {declining.size} ejercicios. El plan sugiere adelantar la descarga.</span>
            <button className="btn sm primary" onClick={() => saveSettings({ deloadWeek: next }).then(() => toast("Descarga programada"))}>Descargar la semana del {shortDate(next)}</button></div>
        )}
        {settings.deloadWeek === next && (
          <div className="alert"><span>La semana del {shortDate(next)} es de descarga. El ciclo de 6 semanas se reinicia después.</span>
            <button className="btn sm" onClick={() => saveSettings({ deloadWeek: null })}>Deshacer</button></div>
        )}
      </div>

      {noteMon && <ClaudeNote mon={noteMon} next={E.addDays(noteMon, 7)} />}

      <div className="sec">Series por músculo</div>
      <div className="card"><Muscles mon={mon} /></div>

      <div className="sec">Cargas para la semana del {shortDate(next)}</div>
      <div className="lead" style={{ margin: "-4px 4px 8px", fontSize: 12 }}>Semana {nph.week} · {nph.name}{nph.adapt ? ": deja 1 rep extra en reserva" : ""}{isCurrent ? ". Se actualiza al registrar esta semana." : ""}</div>
      {S.plan.days.map((d: any) => (
        <div key={d.id}>
          <div className="sec" style={{ marginTop: 10 }}>{dayName(d)} · {focusName(d)}</div>
          <div className="card">
            {recs.filter((r: any) => r.day.id === d.id).map(({ ex, rec }: any) => (
              <div className="rec-row" key={ex.key}>
                <div><b style={{ fontWeight: 560 }}>{ex.name}</b> <span className={"pill " + statusClass(rec.status)}>{statusLabel(rec.status)}</span></div>
                <div className="nx num">{loadTxt(rec, ex)}<small>{repsTxt(rec)}</small></div>
                <div className="why">{rec.why}</div>
              </div>
            ))}
          </div>
        </div>
      ))}

      <button className="btn ghost wide" style={{ marginTop: 8 }} onClick={() => setMethod(!method)} aria-expanded={method}>
        <Icon n="info" size="sm" />Cómo se calculan las cargas
      </button>
      {method && (
        <div className="card pad blk" style={{ fontSize: 14 }}>
          <p><b>Doble progresión con reinicio de reps.</b> <b>Mantener</b> conserva la carga y suma ~1 rep por serie cada sesión hasta llegar al tope del rango en todas. <b>Subir</b> aumenta la carga para que las reps previstas vuelvan al límite inferior, y la escalada empieza de nuevo. La carga nueva sale de tu e1RM con las reps en reserva (Epley): tope de +10% en compuestos y +15% en aislados, nunca menos que el incremento del ejercicio. Si incluso ese incremento es demasiado para una carga ligera, primero subes hasta 3 reps sobre el tope.</p>
          <p><b>Bajar</b> ~5% y reiniciar abajo cuando la mitad de las series quedó bajo el rango. <b>Reiniciar</b> ~10% tras 3 sesiones sin mejorar el e1RM. <b>Estimado</b> fija una primera carga desde el mismo ejercicio en otro día. La semana 1 de cada ciclo deja una rep extra en reserva; la 6 es de descarga. Si registras el RIR de cada serie, el e1RM usa ese RIR real.</p>
          <p><b>Claude</b> marca una carga fijada en la revisión semanal de los lunes; reemplaza la llamada automática solo esa semana. El check-in de llegada solo sugiere RIR extra: nunca cambia cargas.</p>
        </div>
      )}
    </div>
  );
}

function ClaudeNote({ mon, next }: { mon: string; next: string }) {
  const n = E.noteFor(mon);
  const settings = useApp((s) => s.settings);
  const list = (t: string, arr: any) => (Array.isArray(arr) && arr.length ? <><h3 className="h">{t}</h3><ul>{arr.slice(0, 8).map((x: string, k: number) => <li key={k}>{x}</li>)}</ul></> : null);
  const ov = n.overrides && typeof n.overrides === "object" ? Object.values(n.overrides).filter((o: any) => o && typeof o === "object").length : 0;
  const dl = n.deload === true && settings.deloadWeek !== next && !E.phaseOf(next).deload;
  return (
    <>
      <div className="sec">Revisión de Claude · semana del {range(mon)}</div>
      <div className="card pad notec">
        {n.headline && <p style={{ fontSize: 16, fontWeight: 560, margin: "0 0 6px" }}>{n.headline}</p>}
        {n.summary && <p className="lead" style={{ margin: 0 }}>{n.summary}</p>}
        {list("Lo que salió bien", n.wins)}
        {list("A vigilar", n.watch)}
        {list("Esta semana", n.actions)}
        {ov ? <div className="note">{ov} {ov === 1 ? "ajuste de carga aplica" : "ajustes de carga aplican"} a la semana del {shortDate(next)}, marcados como Claude.</div> : null}
        {n.createdAt && <div className="note" style={{ marginTop: 6 }}>Escrita el {shortDate(String(n.createdAt).slice(0, 10))}</div>}
        {dl && <div className="alert"><span>Claude recomienda descargar la semana del {shortDate(next)}.</span><button className="btn sm primary" onClick={() => saveSettings({ deloadWeek: next })}>Descargar esa semana</button></div>}
      </div>
    </>
  );
}

function Muscles({ mon }: { mon: string }) {
  const { done, plan } = E.muscleSets(mon);
  const max = Math.max(20, ...(Object.values(plan) as number[]), ...(Object.values(done) as number[]));
  const pc = (v: number) => (v / max) * 100;
  const f = (v: number) => String(Math.round(v * 10) / 10);
  const low = E.MUSCLES.filter((m: string) => plan[m] < 10);
  return (
    <>
      <div className="vb" role="table" aria-label="Series por músculo">
        {E.MUSCLES.map((m: string) => (
          <div className="vr" role="row" key={m} title={`${m}: ${f(done[m])} de ${f(plan[m])} planeadas`}>
            <span role="rowheader">{MUSCLE_ES[m] || m}</span>
            <span className="bar" role="cell">
              <span className="band" style={{ left: `${pc(10)}%`, width: `${pc(18) - pc(10)}%` }} />
              <span className={"fill" + (plan[m] < 10 ? " low" : "")} style={{ width: `${pc(done[m])}%` }} />
              <span className="tick" style={{ left: `${pc(plan[m])}%` }} />
            </span>
            <span className="c num" role="cell">{f(done[m])}<small> / {f(plan[m])}</small></span>
          </div>
        ))}
        <div className="note" style={{ marginTop: 8 }}>Barra: series hechas · marca: planeadas · zona punteada: meta de 10–18. Músculo principal = 1 serie, secundario = 0.5.</div>
      </div>
      {low.length > 0 && (
        <div className="insight"><Icon n="warn" size="sm" /><span>{low.map((m: string) => MUSCLE_ES[m] || m).join(", ")} {low.length === 1 ? "queda" : "quedan"} bajo 10 series semanales en el plan.</span></div>
      )}
    </>
  );
}
