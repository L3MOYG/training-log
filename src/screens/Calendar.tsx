import { useState } from "react";
import { E, S, useApp } from "../lib/store";
import { buildEntry, logExs, openSession, useUI } from "../lib/session";
import { momentum } from "../lib/momentum";
import { dayName, focusName, loadTxt, repsTxt, shortDate, statusClass, statusLabel } from "../lib/fmt";
import { Icon, Sheet } from "../components/ui";

const WD = ["L", "M", "M", "J", "V", "S", "D"];
const monthName = (ym: string) => { const s = new Date(ym + "-15T12:00:00").toLocaleDateString("es-MX", { month: "long", year: "numeric" }); return s.charAt(0).toUpperCase() + s.slice(1); };
const addMonths = (ym: string, n: number) => { const d = new Date(ym + "-15T12:00:00"); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 7); };

export function Calendar() {
  useApp((s) => s.rev);
  const health = useApp((s) => s.health);
  const ym = useUI((s) => s.calMonth) || E.todayIso().slice(0, 7);
  const [sel, setSel] = useState<string | null>(null);
  if (!S.plan) return <div className="screen"><div className="empty">Sin plan cargado.</div></div>;
  const today = E.todayIso();
  const m = momentum();
  const first = ym + "-01";
  const start = E.mondayIso(first);
  const weeks: string[][] = [];
  for (let w = 0; w < 6; w++) {
    const row = Array.from({ length: 7 }, (_, i) => E.addDays(start, w * 7 + i));
    if (w > 3 && row[0].slice(0, 7) !== ym) break;
    weeks.push(row);
  }
  const byDate: Record<string, any> = {};
  S.sessions.forEach((s: any) => (byDate[s.date] = s));
  const plannedOn = (date: string) => date > today ? S.plan.days.find((d: any) => E.DAY_WEEKDAY[d.label] === E.parseIso(date).getDay()) : null;
  const inMonth = S.sessions.filter((s: any) => s.date.startsWith(ym));
  const vol = inMonth.reduce((a: number, s: any) => a + (s.totals?.volume || 0), 0);
  const sets = inMonth.reduce((a: number, s: any) => a + (s.totals?.sets || 0), 0);
  const prs = inMonth.reduce((a: number, s: any) => a + (m.perSession[s.id]?.prs.length || 0), 0);
  const durs = inMonth.map((s: any) => E.durationOf(s)).filter((d: any) => d && d >= 10);
  const avgDur = durs.length ? Math.round(durs.reduce((a: number, b: number) => a + b, 0) / durs.length) : null;
  const maxVol = Math.max(1, ...inMonth.map((s: any) => s.totals?.volume || 0));

  return (
    <div className="screen">
      <div className="card pad">
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <h2 className="h" style={{ flex: 1, margin: 0 }}>{monthName(ym)}</h2>
          {ym !== today.slice(0, 7) && <button className="btn sm press" onClick={() => useUI.setState({ calMonth: null })}>Hoy</button>}
          <button className="iconbtn press" aria-label="Mes anterior" onClick={() => useUI.setState({ calMonth: addMonths(ym, -1) })}><Icon n="chevL" /></button>
          <button className="iconbtn press" aria-label="Mes siguiente" onClick={() => useUI.setState({ calMonth: addMonths(ym, 1) })}><Icon n="chevR" /></button>
        </div>
        <div className="cal" role="grid" aria-label={monthName(ym)}>
          <div className="calrow head" role="row"><span className="wk" />{WD.map((d, i) => <span key={i} role="columnheader">{d}</span>)}</div>
          {weeks.map((row) => {
            const ph = E.phaseOf(row[0]);
            return (
              <div className={"calrow" + (ph.deload ? " deload" : "")} role="row" key={row[0]}>
                <span className="wk num" title={`Semana ${ph.week} de 6 · ${ph.name}`}>S{ph.week}</span>
                {row.map((date) => {
                  const s = byDate[date], p = !s && plannedOn(date), out = date.slice(0, 7) !== ym;
                  const pr = s && m.perSession[s.id]?.prs.length;
                  const hc = health[date]?.charge;
                  const v = s ? 0.35 + 0.65 * ((s.totals?.volume || 0) / maxVol) : 0;
                  return (
                    <button key={date} role="gridcell" className={"cday press" + (out ? " out" : "") + (date === today ? " today" : "") + (s ? " has" : "") + (sel === date ? " sel" : "")}
                      aria-label={`${shortDate(date)}${s ? `, sesión ${s.day}` : p ? `, toca ${p.id}` : ""}${pr ? `, ${pr} récords` : ""}`} onClick={() => setSel(date)}>
                      <span className="dn num">{E.parseIso(date).getDate()}</span>
                      {s ? <span className="badge2" style={{ background: `color-mix(in srgb, var(--accent) ${Math.round(v * 100)}%, var(--surface-2))` }}>{s.day}</span>
                        : p ? <span className="badge2 plan">{p.id}</span> : <span className="badge2 none" />}
                      {pr ? <span className="prdot" aria-hidden="true" /> : null}
                      {hc != null ? <span className="hc" style={{ width: `${Math.max(8, hc)}%` }} aria-hidden="true" /> : null}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
        <div className="note" style={{ marginTop: 8 }}>Tono del día = volumen · punto = récord · barra = HybridCharge · S = semana del ciclo</div>
      </div>

      <div className="tiles four" style={{ margin: "10px 0" }}>
        <div className="tile"><div className="n num">{inMonth.length}</div><div className="l">Sesiones</div></div>
        <div className="tile"><div className="n num">{sets}</div><div className="l">Series</div></div>
        <div className="tile"><div className="n num">{prs}</div><div className="l">Récords</div></div>
        <div className="tile"><div className="n num">{avgDur ? E.hm(avgDur) : "–"}</div><div className="l">Duración media</div></div>
      </div>
      <div className="note" style={{ margin: "0 4px 10px" }}>Volumen del mes: {Math.round(E.toU(vol)).toLocaleString("en-US")} {S.unit}</div>

      {inMonth.length > 0 && (
        <>
          <div className="sec">Sesiones del mes</div>
          <div className="card">
            {inMonth.map((s: any) => {
              const d = E.planDay(s.day), x = m.perSession[s.id];
              return (
                <button key={s.id} className="list-row press" onClick={() => setSel(s.date)}>
                  <span className="badge2" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{s.day}</span>
                  <span className="lb">{dayName(d)} {shortDate(s.date)} · {focusName(d)}<small className="num">{s.totals?.sets} series · {Math.round(E.toU(s.totals?.volume || 0)).toLocaleString("en-US")} {S.unit}{E.durationOf(s) ? ` · ${E.hm(E.durationOf(s))}` : ""}{x?.prs.length ? ` · ${x.prs.length} ${x.prs.length === 1 ? "récord" : "récords"}` : ""}</small></span>
                  <Icon n="chevR" />
                </button>
              );
            })}
          </div>
        </>
      )}
      <DaySheet date={sel} onClose={() => setSel(null)} />
    </div>
  );
}

function DaySheet({ date, onClose }: { date: string | null; onClose: () => void }) {
  const health = useApp((s) => s.health);
  if (!date) return <Sheet open={false} onClose={onClose} title="Día">{null}</Sheet>;
  const s = S.sessions.find((x: any) => x.date === date);
  const today = E.todayIso();
  const p = !s ? S.plan.days.find((d: any) => E.DAY_WEEKDAY[d.label] === E.parseIso(date).getDay()) : null;
  const h = health[date];
  const m = momentum();
  const ph = E.phaseOf(E.mondayIso(date));
  let body;
  if (s) {
    const d = E.planDay(s.day), x = m.perSession[s.id];
    body = (
      <>
        <h2>{dayName(d)} {shortDate(s.date)} · {s.day} {focusName(d)}</h2>
        <div className="sub">Semana {ph.week} de 6 · {ph.name}{x ? ` · +${x.total} XP` : ""}</div>
        <div className="tiles">
          <div className="tile"><div className="n num">{s.totals?.sets}</div><div className="l">Series</div></div>
          <div className="tile"><div className="n num">{Math.round(E.toU(s.totals?.volume || 0)).toLocaleString("en-US")}<small> {S.unit}</small></div><div className="l">Volumen</div></div>
          <div className="tile"><div className="n num">{E.durationOf(s) ? E.hm(E.durationOf(s)) : "–"}</div><div className="l">Duración</div></div>
          <div className="tile"><div className="n num">{x?.prs.length || 0}</div><div className="l">Récords</div></div>
        </div>
        <h3 className="h">Ejercicios</h3>
        <div className="card">
          {(s.entries || []).map((en: any) => {
            const done = en.sets.filter((q: any) => q.done && Number(q.r) > 0); if (!done.length) return null;
            const u = E.uOf(en.key), w = Math.max(...done.map((q: any) => Number(q.w) || 0));
            const pr = x?.prs.find((q) => q.key === en.key);
            return (
              <div className="rec-row" key={en.key}>
                <div>{en.name}{pr ? <span className="pill up" style={{ marginLeft: 6 }}><Icon n="spark" size="xs" /></span> : null}</div>
                <div className="nx num">{w ? `${E.fmtW(w, u)} ${u}` : "BW"}<small>{done.map((q: any) => q.r).join("·")}</small></div>
              </div>
            );
          })}
        </div>
      </>
    );
  } else if (p && date >= today) {
    const b = buildEntry(p.id, date);
    const exs = b ? logExs(p.id, b.entry) : [];
    body = (
      <>
        <h2>{dayName(p)} {shortDate(date)} · toca {p.id} {focusName(p)}</h2>
        <div className="sub">Semana {ph.week} de 6 · {ph.name} · cargas calculadas con tu historial de hoy</div>
        <div className="card">
          {exs.map((ex: any) => { const r = E.recommend(ex, p.id, date); return (
            <div className="rec-row" key={ex.key}><div>{ex.name} <span className={"pill " + statusClass(r.status)}>{statusLabel(r.status)}</span></div><div className="nx num">{loadTxt(r, ex)}<small>{repsTxt(r)}</small></div></div>
          ); })}
        </div>
      </>
    );
  } else {
    body = (<><h2>{shortDate(date)}</h2><div className="sub">{date < today ? "Sin sesión registrada" : "Día de descanso"}</div></>);
  }
  return (
    <Sheet open={!!date} onClose={onClose} title={`Día ${date}`}>
      {body}
      {h && (h.charge != null || h.sleepH != null || h.rhr != null || h.hrv != null) && (
        <>
          <h3 className="h">Recuperación</h3>
          <div className="tiles four">
            <div className="tile"><div className="n num">{h.charge ?? "–"}</div><div className="l">HybridCharge</div></div>
            <div className="tile"><div className="n num">{h.sleepH ?? "–"}</div><div className="l">Sueño h</div></div>
            <div className="tile"><div className="n num">{h.rhr ?? "–"}</div><div className="l">FC reposo</div></div>
            <div className="tile"><div className="n num">{h.hrv ?? "–"}</div><div className="l">VFC ms</div></div>
          </div>
        </>
      )}
      <div className="xact" style={{ marginTop: 14 }}>
        {s && <button className="btn press" onClick={() => { onClose(); useUI.setState({ summaryId: s.id }); }}>Ver resumen</button>}
        {(s || (p && date >= today)) && <button className="btn primary press" style={{ marginLeft: "auto" }} onClick={() => { onClose(); openSession((s || p).day || p.id, date); }}>Abrir en Hoy</button>}
        {!s && !(p && date >= today) && <button className="btn primary press" style={{ marginLeft: "auto" }} onClick={onClose}>Cerrar</button>}
      </div>
    </Sheet>
  );
}
