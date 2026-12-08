import { useState } from "react";
import { motion } from "motion/react";
import { E, S, useApp } from "../lib/store";
import { buildEntry, go, logExs, makeupPlan, moveSlots, openSession, useUI } from "../lib/session";
import { toast } from "sonner";
import { momentum, levelTitle } from "../lib/momentum";
import { dayName, focusName, wdName, loadTxt, readinessExtra, shortDate } from "../lib/fmt";
import { Icon, Num, Sheet, haptic } from "../components/ui";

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

  // This week's schedule (moves included). Next session: today's pending one, else the next pending one.
  const sched = E.weekSchedule(mon);
  const todaySlot = sched.find((x: any) => x.date === today && !x.session && !x.paused);
  const savedToday = S.sessions.find((s: any) => s.date === today) || null;
  const upcoming = sched.find((x: any) => !x.session && !x.paused && x.date > today);
  const nx = todaySlot || upcoming || E.nextSlot();
  const next = { d: nx.d, date: nx.date, moved: !!nx.moved, planned: nx.planned };
  const pz = E.pauseAt(today);
  const paused = !!pz && !savedToday;
  const missed = !todaySlot && !savedToday && !pz ? sched.find((x: any) => !x.session && !x.paused && x.date < today) : null;
  const b = buildEntry(next.d.id, next.date);
  const exs = b ? logExs(next.d.id, b.entry) : [];
  const recs = exs.map((ex: any) => E.recommend(ex, next.d.id, next.date));
  const ups = recs.filter((r: any) => r.status === "increase").length;
  const draft = drafts[`${next.date}_${next.d.id}`];
  const doneSets = draft ? draft.entries.reduce((a: number, e: any) => a + e.sets.filter((x: any) => x.done).length, 0) : 0;

  const h = health[today] || {};
  const hasH = h.charge != null || h.sleepH != null || h.rhr != null || h.hrv != null;
  const lifts = E.allExercises().filter((e: any) => e.type === "Compound" && !E.isBW(e))
    .map((e: any) => ({ e, h: E.weeklyBests(E.historyFor(e.key), "best") }))
    .filter((x: any) => x.h.length >= 3).sort((a: any, b: any) => b.h.length - a.h.length).slice(0, 3);
  const prevMon = E.addDays(mon, -7);
  const note = E.noteFor(prevMon) ? { mon: prevMon, n: E.noteFor(prevMon) } : null;
  const lastSaved = S.sessions[0];

  // ring data: this week's three sessions, the six-week cycle, and the level
  const weekDays = S.plan.days.map((d: any) => {
    const x = sched.find((y: any) => y.day === d.id);
    return { id: d.id, done: !!x?.session, next: next.d.id === d.id && next.date <= E.addDays(mon, 6), date: x?.date };
  });
  const daysTo = Math.round((E.parseIso(next.date) - E.parseIso(today)) / 86400000);
  const isToday = next.date === today && !savedToday;
  const backIn = pz ? Math.round((E.parseIso(pz.until) - E.parseIso(today)) / 86400000) : 0;
  const eyebrow = paused ? "En pausa" : savedToday ? "Hoy · completada" : isToday ? (doneSets ? "Hoy · en curso" : "Hoy toca") : "Próxima sesión";
  const sub = paused
    ? `${backIn === 1 ? "día" : "días"} · regreso ${wdName(next.date, true)} ${shortDate(next.date)}`
    : savedToday
    ? `${savedToday.totals?.sets} series · ${Math.round(E.toU(savedToday.totals?.volume || 0)).toLocaleString("en-US")} ${S.unit}`
    : `${focusName(next.d)} · ${isToday ? "≈" + E.hm(E.estMinutes(exs, recs)) : daysTo === 1 ? "mañana" : `${wdName(next.date).toLowerCase()} ${E.parseIso(next.date).getDate()}`}${next.moved && !isToday ? " · movida" : ""}`;
  const extra = readinessExtra(null, h);

  return (
    <div className="screen home">
      <div className={"dial-wrap" + (paused ? " paused" : "")}>
        <div className={"dial-glow" + (isToday ? " live" : "")} aria-hidden="true" />
        <Dial weekDays={weekDays} cycleWeek={ph.week} deload={!!ph.deload} pct={m.lv.pct}
          label={(paused ? `En pausa. Faltan ${backIn} días: vuelves el ${wdName(next.date)} ${shortDate(next.date)} con ${next.d.id} ${focusName(next.d)}.` : `${eyebrow}: ${savedToday ? savedToday.day : next.d.id} ${focusName(next.d)}.`) + ` Semana ${ph.week} de 6. ${weekDays.filter((w: any) => w.done).length} de 3 sesiones esta semana. Nivel ${m.lv.level}.`}>
          <div className="dial-eyebrow">{eyebrow}</div>
          <div className="dial-letter num">{paused ? backIn : savedToday ? <Icon n="check" /> : next.d.id}</div>
          <div className="dial-sub num">{sub}</div>
        </Dial>
      </div>
      <motion.div className="dial-meta" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.4 }}>
        {paused ? (
          <>
            <span>{pz.note || "Pausa"}</span>
            <span className="dot" />
            <span>{E.pauseDays(pz) >= E.LONG_PAUSE ? "Ciclo nuevo al volver" : "El ciclo sigue"}</span>
          </>
        ) : (
          <>
            <span>Semana {ph.week} de 6 · {ph.name}</span>
            <span className="dot" />
            <span>{weekDays.filter((w: any) => w.done).length} de 3 esta semana</span>
          </>
        )}
      </motion.div>

      <R i={1}>
        <div className="cta-row">
          {paused ? (
            <button className="btn pill press" onClick={() => go("ajustes")}>Editar pausa</button>
          ) : savedToday ? (
            <>
              <button className="btn primary pill press" onClick={() => useUI.setState({ summaryId: savedToday.id })}>Ver resumen</button>
              <button className="btn pill press" onClick={() => openSession(next.d.id, next.date)}>Siguiente · {wdName(next.date, true)}</button>
            </>
          ) : (
            <button className={"btn primary pill press" + (isToday ? " ready" : "")} onClick={() => openSession(next.d.id, next.date)}>
              {doneSets ? `Continuar · ${doneSets} series` : isToday ? "Empezar sesión" : "Ver la sesión"}{ups && !doneSets ? <span className="cta-badge num">{ups} ↑</span> : null}
            </button>
          )}
        </div>
        {missed && (
          <div className="makeup">
            <span><b>{missed.day} · {focusName(missed.d)}</b> quedó pendiente del {wdName(missed.date).toLowerCase()}</span>
            <button className="btn pill press" onClick={() => {
              const plan = makeupPlan(missed.day);
              moveSlots(mon, plan);
              haptic(10);
              const rest = Object.entries(plan).filter(([k]) => k !== missed.day).map(([k, v]) => `${k} pasa al ${wdName(v).toLowerCase()} ${E.parseIso(v).getDate()}`);
              toast(`${missed.day} hoy`, { description: [...rest, "El plan no cambia"].join(" · ") });
            }}>Hacerla hoy</button>
          </div>
        )}
      </R>

      <R i={2}>
        <button className="stats press" onClick={() => setAch(true)} aria-label="Nivel, racha y récords: ver logros">
          <span className="stat-i"><span className="sv num"><Num value={m.lv.level} decimals={0} /></span><span className="sl">Nivel · {levelTitle(m.lv.level)}</span><span className="sbar"><i style={{ width: `${m.lv.pct * 100}%` }} /></span></span>
          <span className="stat-i"><span className="sv num"><Num value={m.streak} decimals={0} /></span><span className="sl">{m.streak === 1 ? "Semana" : "Semanas"} de racha</span></span>
          <span className="stat-i"><span className="sv num"><Num value={m.prs} decimals={0} /></span><span className="sl">Récords</span></span>
        </button>
      </R>

      {hasH && (
        <R i={3}>
          <div className="panel">
            <div className="panel-h"><span>Recuperación</span>{extra > 0 && <span className="chip sig">RIR +{extra}</span>}</div>
            <div className="recov num">
              {h.charge != null && <span><b>{h.charge}</b><small>Charge</small></span>}
              {h.sleepH != null && <span><b>{h.sleepH}</b><small>h sueño</small></span>}
              {h.rhr != null && <span><b>{h.rhr}</b><small>lpm reposo</small></span>}
              {h.hrv != null && <span><b>{h.hrv}</b><small>ms VFC</small></span>}
            </div>
          </div>
        </R>
      )}

      {lifts.length > 0 && (
        <R i={4}>
          <div className="panel">
            <div className="panel-h"><span>Fuerza estimada</span><span className="faint">{lifts[0].h.length} semanas</span></div>
            {lifts.map(({ e, h: wk }: any) => {
              const u = E.uOf(e.key), first = wk[0].best, last = wk[wk.length - 1].best;
              const pct = Math.round(((last - first) / first) * 100);
              return (
                <button key={e.key} className="liftrow press" onClick={() => { useUI.setState({ progressKey: e.key }); go("progreso"); }}>
                  <span className="ln">{e.name}<small className={"num" + (pct < 0 ? " neg" : "")}>{pct >= 0 ? "+" : ""}{pct}%</small></span>
                  <Spark data={wk.map((p: any) => p.best)} label={`e1RM de ${e.name}`} />
                  <span className="lv num">{E.fmtU(Math.round(E.toU(last, u)), u)}<small> {u}</small></span>
                </button>
              );
            })}
          </div>
        </R>
      )}

      {note && (
        <R i={5}>
          <button className="noteline press" onClick={() => { useUI.setState({ reviewWeek: null }); go("semana"); }}>
            <span className="nl-k">Claude</span>
            <span className="nl-t">{note.n.headline || "Revisión lista"}</span>
            <Icon n="chevR" size="sm" />
          </button>
        </R>
      )}

      <R i={6}>
        <nav className="footlinks" aria-label="Atajos">
          <button className="press" onClick={() => go("semana")}>Semana</button>
          <button className="press" onClick={() => go("calendario")}>Calendario</button>
          <button className="press" onClick={() => useUI.setState({ sched: true })}>Reprogramar</button>
          <button className="press" onClick={() => go("plan")}>Plan</button>
          <button className="press" onClick={() => lastSaved && useUI.setState({ summaryId: lastSaved.id })} disabled={!lastSaved}>Último resumen</button>
        </nav>
      </R>

      <Sheet open={ach} onClose={() => setAch(false)} title="Logros">
        <h2>Nivel {m.lv.level} · {levelTitle(m.lv.level)}</h2>
        <div className="sub num">{m.xp.toLocaleString("en-US")} XP · {m.sessions} sesiones · {m.sets.toLocaleString("en-US")} series · {m.prs} récords</div>
        <div className="meter" style={{ marginBottom: 6 }}><i style={{ width: `${m.lv.pct * 100}%` }} /></div>
        <div className="note" style={{ marginBottom: 14 }}>{(m.lv.need - m.lv.into).toLocaleString("en-US")} XP para el nivel {m.lv.level + 1}. +10 XP por serie · +50 por sesión completa · +40 por récord · +100 por semana con 3 sesiones.</div>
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

// Three concentric rings: this week's sessions (outer), the 6-week cycle (middle), the level (inner).
const P2 = (r: number, deg: number) => { const a = ((deg - 90) * Math.PI) / 180; return [150 + r * Math.cos(a), 150 + r * Math.sin(a)]; };
const arc = (r: number, a0: number, a1: number) => { const [x0, y0] = P2(r, a0), [x1, y1] = P2(r, a1); return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
const EASE = [0.23, 1, 0.32, 1] as const;
function Dial({ weekDays, cycleWeek, deload, pct, label, children }: { weekDays: any[]; cycleWeek: number; deload: boolean; pct: number; label: string; children: any }) {
  const seg = (n: number, i: number, gap: number) => { const w = 360 / n; return [i * w + gap / 2, (i + 1) * w - gap / 2]; };
  return (
    <div className="dial" role="img" aria-label={label}>
      <svg viewBox="0 0 300 300" aria-hidden="true">
        {weekDays.map((w, i) => {
          const [a0, a1] = seg(weekDays.length, i, 10);
          return (
            <g key={w.id}>
              <path d={arc(138, a0, a1)} className="trk" strokeWidth="10" />
              {w.done && <motion.path d={arc(138, a0, a1)} stroke="var(--accent)" strokeWidth="10" fill="none" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.15 + i * 0.12, duration: 0.7, ease: EASE }} />}
              {!w.done && w.next && <path d={arc(138, a0, a1)} stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="2 6" fill="none" strokeLinecap="round" />}
              {(() => { const [x, y] = P2(138, (a0 + a1) / 2); return <text x={x} y={y + 4} textAnchor="middle" className={"seglab" + (w.done ? " on" : "")}>{w.id}</text>; })()}
            </g>
          );
        })}
        {Array.from({ length: 6 }, (_, i) => {
          const [a0, a1] = seg(6, i, 6), wk = i + 1;
          const col = wk === 6 ? "var(--signal)" : "var(--accent)";
          const op = wk < cycleWeek ? 0.45 : wk === cycleWeek ? 1 : 0;
          return (
            <g key={i}>
              <path d={arc(118, a0, a1)} className="trk" strokeWidth="4" />
              {op > 0 && <motion.path d={arc(118, a0, a1)} stroke={col} strokeOpacity={op} strokeWidth="4" fill="none" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.5 + i * 0.06, duration: 0.5, ease: EASE }} />}
            </g>
          );
        })}
        <circle cx="150" cy="150" r="104" className="trk" strokeWidth="2" fill="none" />
        <motion.circle cx="150" cy="150" r="104" stroke="var(--accent)" strokeWidth="2" fill="none" strokeLinecap="round" transform="rotate(-90 150 150)"
          initial={{ pathLength: 0 }} animate={{ pathLength: Math.max(0.005, pct) }} transition={{ delay: 0.8, duration: 1, ease: EASE }} />
        {deload && <circle cx="150" cy="150" r="96" fill="none" stroke="var(--signal)" strokeOpacity="0.25" strokeWidth="1" />}
      </svg>
      <motion.div className="dial-center" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1, duration: 0.5, ease: EASE }}>{children}</motion.div>
    </div>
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
