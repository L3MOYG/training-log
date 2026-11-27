import { useMemo } from "react";
import { ComposedChart, Line, Scatter, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip, BarChart, Bar, Cell } from "recharts";
import { E, S, useApp } from "../lib/store";
import { setExUnit, useUI } from "../lib/session";
import { dayName, loadTxt, repsTxt, shortDate, statusClass, statusLabel } from "../lib/fmt";
import { Icon, Num, Seg } from "../components/ui";

const DAY = 86400000;

export function Progress() {
  useApp((s) => s.rev);
  const key = useUI((s) => s.progressKey);
  if (!S.plan) return <div className="screen"><div className="empty">Sin plan cargado.</div></div>;
  const exs = E.allExercises();
  const ex = exs.find((e: any) => e.key === key) || exs[0];
  const u = E.uOf(ex.key), bw = E.isBW(ex), added = E.isAdded(ex);
  const h = E.historyFor(ex.key);
  const R = E.recordsFor(ex.key, null);
  const metric = bw ? "reps" : "best";
  const unitLbl = bw ? "reps" : u;
  const fmt = (v: number) => (bw ? String(Math.round(v)) : E.fmtU(Math.round(v * 10) / 10, u));
  const tr = E.trendOf(h, metric);
  const hz = h.length ? E.projHorizon(h[h.length - 1].date) : null;
  const wkb = E.weeklyBests(h, metric).filter((p: any) => p[metric] > 0);
  const first = wkb[0], lastH = wkb[wkb.length - 1];
  const chg = wkb.length > 1 && first[metric] ? Math.round(((lastH[metric] - first[metric]) / first[metric]) * 100) : null;
  const pdays = S.plan.days.filter((d: any) => d.exercises.some((e: any) => E.ownsKey(e, ex.key)));

  let trendTxt = "";
  if (tr && hz) {
    const wk = tr.slope * 7;
    trendTxt = tr.slope > 0
      ? `Tendencia ${fmt(wk) === "0" ? "menor a 1" : "+" + fmt(wk)} ${unitLbl}/semana en las últimas ${tr.n} semanas. Si se mantiene: ~${fmt(lastH[metric] + tr.slope * ((E.parseIso(hz.endIso) - E.parseIso(lastH.date)) / DAY))} ${unitLbl} el ${shortDate(hz.endIso)}, al cerrar la acumulación de ${hz.which}. Las ganancias iniciales son rápidas: espera que el ritmo baje.`
      : `Plana o a la baja en las últimas ${tr.n} semanas, así que no hay proyección. Revisa la llamada de este ejercicio en Semana.`;
  } else if (h.length) trendTxt = "La tendencia y la proyección aparecen tras 3 semanas registrando este ejercicio.";

  return (
    <div className="screen">
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <select className="input" id="progress-ex" aria-label="Ejercicio" value={ex.key} onChange={(e) => useUI.setState({ progressKey: e.target.value })} style={{ flex: 1 }}>
          {exs.map((e: any) => <option key={e.key} value={e.key}>{e.name}</option>)}
        </select>
        {!bw && <div style={{ width: 104 }}><Seg label="Unidad" value={u} onChange={(v) => setExUnit(ex.key, v as any)} options={[{ v: "kg", label: "kg" }, { v: "lb", label: "lb" }]} /></div>}
      </div>

      <div className="card" style={{ marginTop: 10 }}>
        <div className="hero">
          <div className="lab">{bw ? "Total de reps por sesión" : added ? "e1RM del lastre" : "Fuerza estimada · e1RM"}</div>
          <div className="val num">
            {bw ? <Num value={R.reps || 0} decimals={0} /> : <Num value={R.e1 ? Number(E.fmtW(R.e1, u)) : 0} decimals={u === "lb" ? 1 : 2} />}
            <small>{bw ? "reps en una serie" : u}</small>
          </div>
          <div className="dlt">{chg == null ? "Récord histórico" : `${chg >= 0 ? "+" : ""}${chg}% desde la primera semana`}{!bw && R.e1Date ? ` · récord el ${shortDate(R.e1Date)}` : ""}</div>
          <TrendChart h={h} metric={metric} tr={tr} hz={hz} fmt={fmt} unitLbl={unitLbl} />
          {trendTxt && <div className="note" style={{ marginTop: 6 }}>{trendTxt}</div>}
        </div>
      </div>

      <div className="tiles" style={{ margin: "10px 0" }}>
        {bw ? (
          <>
            <div className="tile"><div className="n num">{R.sessReps || "–"}</div><div className="l">Mejor total en sesión</div></div>
            <div className="tile"><div className="n num">{h.length}</div><div className="l">Sesiones registradas</div></div>
          </>
        ) : (
          <>
            <div className="tile"><div className="n num">{R.w ? <>{added ? "+" : ""}{E.fmtW(R.w, u)}<small> {u} × {R.wr}</small></> : "–"}</div><div className="l">Serie más pesada{R.wDate ? ` · ${shortDate(R.wDate)}` : ""}</div></div>
            <div className="tile"><div className="n num">{h.length}</div><div className="l">Sesiones registradas</div></div>
          </>
        )}
      </div>

      <div className="sec">Próximas sesiones</div>
      <div className="card">
        {pdays.map((d: any) => {
          const e = E.findEx(d.id, ex.key); const nd = E.nextDateFor(d.id); const r = E.recommend(e, d.id, nd); const p = E.nextIncreaseTxt(e, d.id, r, nd);
          return (
            <div className="rec-row" key={d.id}>
              <div><b style={{ fontWeight: 560 }}>{dayName(d)} · {shortDate(nd)}</b> <span className={"pill " + statusClass(r.status)}>{statusLabel(r.status)}</span></div>
              <div className="nx num">{loadTxt(r, e)}<small>{repsTxt(r)}</small></div>
              {p ? <div className="why">{p}</div> : null}
            </div>
          );
        })}
      </div>

      {!bw && pdays.map((d: any) => {
        const e = E.findEx(d.id, ex.key), nd = E.nextDateFor(d.id), r = E.recommend(e, d.id, nd);
        const path = E.progressionPath(e, d.id, r, nd, 8);
        if (path.length < 2) return null;
        return (
          <div key={"p" + d.id}>
            <div className="sec">Ruta de progresión · {dayName(d)} · {e.reps} reps</div>
            <div className="card scroll">
              <table className="t num">
                <thead><tr><th>Fecha</th><th>Carga</th><th>Reps</th><th>Paso</th></tr></thead>
                <tbody>
                  {path.map((q: any, k: number) => (
                    <tr key={k} className={q.kind === "jump" ? "jump" : q.kind === "deload" ? "dl" : ""}>
                      <td>{shortDate(q.date)}</td><td>{E.fmtU(q.load, u)} {u}{added ? " lastre" : ""}</td><td>{E.repTxt(q.reps)}</td>
                      <td>{q.kind === "jump" ? "Sube carga, reinicia reps" : q.kind === "deload" ? "Descarga" : k === 0 ? "Siguiente sesión" : "+1 rep por serie"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}

      {!bw && !added && <RepMax ex={ex} h={h} u={u} />}

      <div className="sec">Historial</div>
      <div className="card scroll">
        {h.length ? (
          <table className="t num">
            <thead><tr>{bw ? <><th>Fecha</th><th>Día</th><th>Reps</th><th>Total</th></> : <><th>Fecha</th><th>Día</th><th>Carga</th><th>Reps</th><th>e1RM</th></>}</tr></thead>
            <tbody>
              {[...h].reverse().slice(0, 20).map((p: any) => (
                <tr key={p.date + p.day}>
                  <td>{shortDate(p.date)}</td><td>{p.day}</td>
                  {bw ? <><td>{p.sets.map((s: any) => s.r).join(", ")}</td><td>{p.reps}</td></>
                    : <><td>{E.fmtU(p.top, u)} {u}</td><td>{p.sets.map((s: any) => s.r).join(", ")}</td><td>{E.fmtU(Math.round(p.best * 10) / 10, u)}</td></>}
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="empty">Aún no hay series de este ejercicio.</div>}
      </div>

      <div className="sec">Volumen semanal</div>
      <div className="card pad"><WeeklyVolume /></div>
    </div>
  );
}

function TrendChart({ h, metric, tr, hz, fmt, unitLbl }: any) {
  const data = useMemo(() => {
    if (h.length < 2) return null;
    const wk = E.weeklyBests(h, metric);
    const pts = h.map((p: any) => ({ t: E.parseIso(p.date).getTime(), all: p[metric], best: wk.includes(p) ? p[metric] : null, date: p.date }));
    const proj = tr && tr.slope > 0 && hz;
    let projPts: any[] = [];
    if (proj) {
      const last = wk[wk.length - 1];
      const t0 = E.parseIso(last.date).getTime(), t1 = E.parseIso(hz.endIso).getTime();
      projPts = [{ t: t0, proj: last[metric] }, { t: t1, proj: last[metric] + tr.slope * ((t1 - t0) / DAY) }];
    }
    return { pts, projPts };
  }, [h, metric, tr, hz]);
  if (!data) return <div className="empty">Registra este ejercicio en dos sesiones para ver la tendencia.</div>;
  const all = [...data.pts, ...data.projPts];
  const vals = all.flatMap((p: any) => [p.all, p.proj].filter((v) => v != null));
  const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo) * 0.15 || 1;
  return (
    <div className="chartbox" role="img" aria-label={`Tendencia en ${unitLbl}`}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={all} margin={{ top: 10, right: 8, bottom: 0, left: -18 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis dataKey="t" type="number" domain={["dataMin", "dataMax"]} scale="time" tickFormatter={(t) => shortDate(E.iso(new Date(t)))} tickLine={false} axisLine={false} minTickGap={36} />
          <YAxis domain={[Math.floor(lo - pad), Math.ceil(hi + pad)]} tickLine={false} axisLine={false} width={44} tickFormatter={(v) => fmt(v)} />
          <Tooltip cursor={{ stroke: "var(--line)" }} contentStyle={{ background: "var(--surface-2)", border: 0, borderRadius: 10, color: "var(--ink)", fontSize: 12 }}
            labelFormatter={(t) => shortDate(E.iso(new Date(t as number)))} formatter={(v: any, n: any) => [`${fmt(v)} ${unitLbl}`, n === "proj" ? "Proyección" : n === "best" ? "Mejor de la semana" : "Sesión"]} />
          <Scatter dataKey="all" fill="var(--faint)" isAnimationActive={false} />
          <Line dataKey="best" stroke="var(--accent)" strokeWidth={2} dot={{ r: 3.5, fill: "var(--surface)", stroke: "var(--accent)", strokeWidth: 2 }} connectNulls isAnimationActive={false} />
          <Line dataKey="proj" stroke="var(--accent)" strokeWidth={2} strokeDasharray="5 5" strokeOpacity={0.7} dot={false} connectNulls isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function RepMax({ ex, h, u }: any) {
  if (!h.length) return null;
  const lastT = E.parseIso(h[h.length - 1].date).getTime();
  const base = Math.max(...h.filter((p: any) => lastT - E.parseIso(p.date).getTime() <= 28 * DAY).map((p: any) => p.best));
  if (!(base > 0)) return null;
  const st = E.stepU(ex, u), reps = [1, 3, 5, 6, 8, 10, 12, 15];
  return (
    <>
      <div className="sec">Cargas máximas estimadas</div>
      <div className="card pad">
        <div className="scroll">
          <table className="t num">
            <thead><tr><th>Reps</th>{reps.map((r) => <th key={r}>{r}</th>)}</tr></thead>
            <tbody><tr><td>{u}</td>{reps.map((r) => <td key={r}><b>{E.fmtU(r === 1 ? E.snap(base, st, "down") : E.snap(base / (1 + r / 30), st, "down"), u)}</b></td>)}</tr></tbody>
          </table>
        </div>
        <div className="note" style={{ marginTop: 8 }}>Desde tu mejor e1RM de las últimas 4 semanas ({E.fmtU(Math.round(base * 10) / 10, u)} {u}). Para dejar reps en reserva usa la carga de tantas reps más: 6 reps a RIR 2 = carga de 8.</div>
      </div>
    </>
  );
}

function WeeklyVolume() {
  const unit = S.unit;
  const mon = E.thisMonday();
  const weeks = [];
  for (let k = 7; k >= 0; k--) { const s = E.addDays(mon, -7 * k); weeks.push({ start: s, label: shortDate(s), v: Math.round(E.toU(E.weekTotals(s).vol, unit)) }); }
  if (!weeks.some((w) => w.v)) return <div className="empty">El volumen semanal aparece al guardar sesiones.</div>;
  return (
    <div className="chartbox" role="img" aria-label="Volumen semanal, últimas 8 semanas">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={weeks} margin={{ top: 8, right: 4, bottom: 0, left: -12 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} interval={1} />
          <YAxis tickLine={false} axisLine={false} width={42} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : v)} />
          <Tooltip cursor={{ fill: "var(--surface-2)" }} contentStyle={{ background: "var(--surface-2)", border: 0, borderRadius: 10, color: "var(--ink)", fontSize: 12 }} formatter={(v: any) => [`${Number(v).toLocaleString("en-US")} ${unit}`, "Volumen"]} />
          <Bar dataKey="v" radius={[5, 5, 0, 0]} isAnimationActive={false}>
            {weeks.map((w, k) => <Cell key={k} fill="var(--accent)" fillOpacity={k === weeks.length - 1 ? 1 : 0.5} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
