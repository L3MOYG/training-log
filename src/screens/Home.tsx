import { useState } from "react";
import { motion } from "motion/react";
import { E, S, useApp } from "../lib/store";
import { buildEntry, go, logExs, openSession, useUI } from "../lib/session";
import { momentum, levelTitle } from "../lib/momentum";
import { dayName, focusName, loadTxt, readinessExtra, shortDate } from "../lib/fmt";
import { Icon, Num, Sheet } from "../components/ui";

const WD = ["L", "M", "M", "J", "V", "S", "D"];
const R = ({ i, children }: { i: number; children: any }) => (
  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, duration: 0.35, ease: [0.23, 1, 0.32, 1] }}>{children}</motion.div>
);

export function Home() {
  useApp((s) => s.rev);
  const drafts = useApp((s) => s.drafts);
  const health = useApp((s) => s.health);
  const [ach, setAch] = useState(false);
  if (!S.plan) {
    return (
      <div className="screen">
        <div className="card pad" style={{ marginTop: 8 }}>
          <h2 className="h">Bienvenido</h2>
          <p className="lead">Conecta tu repositorio de datos o importa un respaldo en Ajustes para empezar.</p>
          <button className="btn primary press" onClick={() => go("ajustes")}>Ir a Ajustes</button>
        </div>
      </div>
    );
  }
  const today = E.todayIso();
  const mon = E.thisMonday();
  const m = momentum();
  const ph = E.phaseOf(mon);

  // next session: today if it is a training day not yet saved, else the nearest upcoming one
  const order = S.plan.days.map((d: any) => ({ d, date: E.nextDateFor(d.id) })).sort((a: any, b: any) => (a.date < b.date ? -1 : 1));
  const todayDay = S.plan.days.find((d: any) => E.nearestDateFor(d.id) === today && E.DAY_WEEKDAY[d.label] === new Date().getDay());
  const savedToday = todayDay ? S.sessions.find((s: any) => s.id === `${today}_${todayDay.id}`) : null;
  const next = todayDay && !savedToday ? { d: todayDay, date: today } : order.find((o: any) => o.date > today) || order[0];
  const b = buildEntry(next.d.id, next.date);
  const exs = b ? logExs(next.d.id, b.entry) : [];
  const recs = exs.map((ex: any) => E.recommend(ex, next.d.id, next.date));
  const ups = recs.filter((r: any) => r.status === "increase").length;
  const draft = drafts[`${next.date}_${next.d.id}`];
  const doneSets = draft ? draft.entries.reduce((a: number, e: any) => a + e.sets.filter((x: any) => x.done).length, 0) : 0;

  // the week at a glance
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = E.addDays(mon, i);
    const s = S.sessions.find((x: any) => x.date === date);
    const planned = S.plan.days.find((d: any) => E.DAY_WEEKDAY[d.label] === E.parseIso(date).getDay());
    return { date, s, planned, isToday: date === today };
  });

  const h = health[today] || {};
  const charges = Array.from({ length: 14 }, (_, i) => health[E.addDays(today, i - 13)]?.charge ?? null);
  const lifts = E.allExercises().filter((e: any) => e.type === "Compound" && !E.isBW(e))
    .map((e: any) => ({ e, h: E.weeklyBests(E.historyFor(e.key), "best") }))
    .filter((x: any) => x.h.length >= 3).sort((a: any, b: any) => b.h.length - a.h.length).slice(0, 4);
  const prevMon = E.addDays(mon, -7);
  const note = E.noteFor(prevMon) ? { mon: prevMon, n: E.noteFor(prevMon) } : null;
  const lastSaved = S.sessions[0];


  return (
    <div className="screen home">
      <R i={0}>
        <div className="card hero-next">
          <div className="pad">
            <div className="eyebrow">{savedToday ? "Hoy ya entrenaste" : next.date === today ? "Hoy te toca" : `Próxima sesión · ${dayName(next.d)} ${shortDate(next.date)}`}</div>
            {savedToday ? (
              <>
                <h2 className="big-title">{savedToday.day} · {focusName(E.planDay(savedToday.day))}</h2>
                <div className="lead num">{savedToday.totals?.sets} series · {Math.round(E.toU(savedToday.totals?.volume || 0)).toLocaleString("en-US")} {S.unit}{E.durationOf(savedToday) ? ` · ${E.hm(E.durationOf(savedToday))}` : ""}</div>
                <div className="xact" style={{ marginTop: 12 }}>
                  <button className="btn primary press" onClick={() => useUI.setState({ summaryId: savedToday.id })}>Ver resumen</button>
                  <button className="btn press" onClick={() => openSession(next.d.id, next.date)}>Siguiente: {dayName(next.d)}</button>
                </div>
              </>
            ) : (
              <>
                <h2 className="big-title">{next.d.id} · {focusName(next.d)}</h2>
                <div className="lead num">{exs.length} ejercicios · ≈{E.hm(E.estMinutes(exs, recs))}{ups ? ` · ${ups} ${ups === 1 ? "subida" : "subidas"} de carga` : ""}</div>
                <ul className="nextlist">
                  {exs.slice(0, 4).map((ex: any, i: number) => (
                    <li key={ex.key}><span>{ex.name}</span><span className="num">{loadTxt(recs[i], ex)}{recs[i].status === "increase" ? " ↑" : ""}</span></li>
                  ))}
                  {exs.length > 4 && <li className="faint"><span>y {exs.length - 4} más</span><span /></li>}
                </ul>
                <button className="btn primary wide press" style={{ marginTop: 12 }} onClick={() => openSession(next.d.id, next.date)}>
                  {doneSets ? `Continuar · ${doneSets} series hechas` : next.date === today ? "Empezar sesión" : "Ver la sesión"}<Icon n="chevR" size="sm" />
                </button>
              </>
            )}
          </div>
        </div>
      </R>

      <R i={1}>
        <div className="card pad">
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 10 }}>
            <b style={{ fontWeight: 560, whiteSpace: "nowrap" }}>Esta semana · {week.filter((w) => w.s).length} de 3</b>
            <span className="lead num" style={{ marginLeft: "auto", fontSize: 12, textAlign: "right" }}>S{ph.week} · {ph.name}</span>
          </div>
          <div className="weekstrip">
            {week.map((w, i) => (
              <button key={w.date} className={"wd press" + (w.s ? " on" : w.planned ? " plan" : "") + (w.isToday ? " today" : "")}
                onClick={() => (w.s ? useUI.setState({ summaryId: w.s.id }) : w.planned ? openSession(w.planned.id, w.date) : null)}
                aria-label={`${shortDate(w.date)}${w.s ? ": sesión " + w.s.day : w.planned ? ": toca " + w.planned.id : ""}`}>
                <span className="l">{WD[i]}</span>
                <span className="c">{w.s ? <Icon n="check" size="xs" /> : w.planned ? w.planned.id : ""}</span>
                <span className="d num">{E.parseIso(w.date).getDate()}</span>
              </button>
            ))}
          </div>
          <div className="cycle" aria-hidden="true">{Array.from({ length: 6 }, (_, j) => <i key={j} className={j + 1 < ph.week ? "done" : j + 1 === ph.week ? "now" : ""} />)}</div>
        </div>
      </R>

      <R i={2}>
        <button className="card pad momentum press" onClick={() => setAch(true)} aria-label="Ver logros">
          <Ring pct={m.lv.pct} level={m.lv.level} />
          <span className="mtext">
            <b>Nivel {m.lv.level} · {levelTitle(m.lv.level)}</b>
            <span className="lead num">{(m.lv.need - m.lv.into).toLocaleString("en-US")} XP para el nivel {m.lv.level + 1}</span>
            <span className="mrow2">
              <span className="chip acc"><Icon n="bolt" size="xs" />{m.streak ? `Racha de ${m.streak} ${m.streak === 1 ? "semana" : "semanas"}` : "Completa 3 sesiones para iniciar racha"}</span>
              {m.next && <span className="chip">Siguiente: {m.next.title}</span>}
            </span>
          </span>
          <Icon n="chevR" />
        </button>
      </R>

      <R i={3}>
        <div className="card pad">
          <div style={{ display: "flex", alignItems: "baseline", marginBottom: 8 }}>
            <b style={{ fontWeight: 560 }}>Recuperación de hoy</b>
            {readinessExtra(null, h) > 0 && <span className="chip sig" style={{ marginLeft: "auto" }}>RIR +{readinessExtra(null, h)} sugerido</span>}
          </div>
          {h.charge != null || h.sleepH != null || h.rhr != null ? (
            <div className="tiles four">
              <div className="tile"><div className="n num">{h.charge ?? "–"}</div><div className="l">HybridCharge</div></div>
              <div className="tile"><div className="n num">{h.sleepH ?? "–"}<small> h</small></div><div className="l">Sueño</div></div>
              <div className="tile"><div className="n num">{h.rhr ?? "–"}</div><div className="l">FC reposo</div></div>
              <div className="tile"><div className="n num">{h.hrv ?? "–"}</div><div className="l">VFC ms</div></div>
            </div>
          ) : (
            <div className="lead">Sin datos de hoy. Anótalos en el check-in de la sesión: HybridCharge, sueño, FC en reposo y VFC.</div>
          )}
          {charges.some((c) => c != null) && <div style={{ marginTop: 10 }}><Spark data={charges} label="HybridCharge, 14 días" /></div>}
        </div>
      </R>

      {lifts.length > 0 && (
        <R i={4}>
          <div className="sec">Fuerza estimada</div>
          <div className="lifts">
            {lifts.map(({ e, h: wk }: any) => {
              const u = E.uOf(e.key), first = wk[0].best, last = wk[wk.length - 1].best;
              const pct = Math.round(((last - first) / first) * 100);
              return (
                <button key={e.key} className="card lift press" onClick={() => { useUI.setState({ progressKey: e.key }); go("progreso"); }}>
                  <span className="lname">{e.name}</span>
                  <span className="lval num"><Num value={Math.round(E.toU(last, u) * 10) / 10} decimals={1} /><small> {u}</small></span>
                  <Spark data={wk.map((p: any) => p.best)} label={`e1RM de ${e.name}`} />
                  <span className={"ldelta num" + (pct < 0 ? " neg" : "")}>{pct >= 0 ? "+" : ""}{pct}% en {wk.length} semanas</span>
                </button>
              );
            })}
          </div>
        </R>
      )}

      {note && (
        <R i={5}>
          <button className="card pad press" style={{ width: "100%", textAlign: "left", display: "flex", gap: 12, alignItems: "flex-start", marginTop: 10 }} onClick={() => { useUI.setState({ reviewWeek: null }); go("semana"); }}>
            <Icon n="note" />
            <span style={{ flex: 1 }}><span className="eyebrow">Revisión de Claude · semana del {shortDate(note.mon)}</span><br /><b style={{ fontWeight: 560 }}>{note.n.headline || "Revisión lista"}</b></span>
            <Icon n="chevR" />
          </button>
        </R>
      )}

      <R i={6}>
        <div className="quick">
          <button className="card press" onClick={() => go("semana")}><Icon n="week" /><span>Semana</span></button>
          <button className="card press" onClick={() => go("calendario")}><Icon n="cal" /><span>Calendario</span></button>
          <button className="card press" onClick={() => go("plan")}><Icon n="list" /><span>Plan</span></button>
          <button className="card press" onClick={() => lastSaved && useUI.setState({ summaryId: lastSaved.id })} disabled={!lastSaved}><Icon n="chart" /><span>Último resumen</span></button>
        </div>
      </R>

      <Sheet open={ach} onClose={() => setAch(false)} title="Logros">
        <h2>Nivel {m.lv.level} · {levelTitle(m.lv.level)}</h2>
        <div className="sub num">{m.xp.toLocaleString("en-US")} XP · {m.sessions} sesiones · {m.sets.toLocaleString("en-US")} series · {m.prs} récords</div>
        <div className="meter" style={{ marginBottom: 6 }}><i style={{ width: `${m.lv.pct * 100}%` }} /></div>
        <div className="note" style={{ marginBottom: 14 }}>+10 XP por serie · +50 por sesión completa · +40 por récord · +100 por semana con 3 sesiones</div>
        <div className="achs">
          {m.achievements.map((a) => (
            <div key={a.id} className={"ach" + (a.date ? " got" : "")}>
              <span className="ai"><Icon n={a.icon} size="sm" /></span>
              <span className="lb"><b>{a.title}</b><small>{a.date ? `${a.desc} · ${shortDate(a.date)}` : a.desc}</small></span>
            </div>
          ))}
        </div>
        <button className="btn primary wide" style={{ marginTop: 14 }} onClick={() => setAch(false)}>Listo</button>
      </Sheet>
    </div>
  );
}

function Ring({ pct, level }: { pct: number; level: number }) {
  const r = 26, c = 2 * Math.PI * r;
  return (
    <svg className="ring" viewBox="0 0 64 64" role="img" aria-label={`Nivel ${level}, ${Math.round(pct * 100)}%`}>
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--surface-3)" strokeWidth="6" />
      <motion.circle cx="32" cy="32" r={r} fill="none" stroke="var(--accent)" strokeWidth="6" strokeLinecap="round" transform="rotate(-90 32 32)"
        strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - pct) }} transition={{ duration: 0.9, ease: [0.23, 1, 0.32, 1], delay: 0.2 }} />
      <text x="32" y="37" textAnchor="middle" fontSize="17" fontWeight="600" fill="var(--ink)" style={{ fontVariantNumeric: "tabular-nums" }}>{level}</text>
    </svg>
  );
}

export function Spark({ data, label }: { data: (number | null)[]; label: string }) {
  const pts = data.map((v, i) => [i, v] as [number, number | null]).filter((p) => p[1] != null) as [number, number][];
  if (pts.length < 2) return null;
  const W = 120, H = 32, lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1])), span = hi - lo || 1;
  const x = (i: number) => (i / Math.max(1, data.length - 1)) * (W - 6) + 3, y = (v: number) => H - 4 - ((v - lo) / span) * (H - 8);
  const d = pts.map((p, k) => `${k ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label}>
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={x(last[0])} cy={y(last[1])} r="2.5" fill="var(--accent)" />
    </svg>
  );
}
