import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { E, S, useApp } from "../lib/store";
import { go, useUI } from "../lib/session";
import { computeSummary, type Summary } from "../lib/summary";
import { levelOf, levelTitle } from "../lib/momentum";
import { dayName, focusName, longDate, shortDate } from "../lib/fmt";
import { Icon, Num, Sheet } from "./ui";

const RESULT: Record<string, [string, string]> = { beat: ["Superado", "up"], met: ["Cumplido", ""], miss: ["Corto", "down"], partial: ["Incompleto", "down"] };

// Staggered reveal: each block rises in after the previous one (respects reduced motion via CSS).
const Reveal = ({ i, children }: { i: number; children: any }) => (
  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 + i * 0.07, duration: 0.4, ease: [0.23, 1, 0.32, 1] }}>
    {children}
  </motion.div>
);

export function SessionSummary() {
  const id = useUI((s) => s.summaryId);
  const rev = useApp((s) => s.rev);
  const close = () => useUI.setState({ summaryId: null });
  const s = id ? S.sessions.find((x: any) => x.id === id) : null;
  const sum: Summary | null = useMemo(() => {
    if (!s) return null;
    if (s.summary?.v === 1) return s.summary;
    try { return computeSummary(s.id, s); } catch { return null; }
  }, [id, rev]);
  return (
    <Sheet open={!!s && !!sum} onClose={close} title="Resumen de la sesión" full>
      {s && sum ? <Body s={s} sum={sum} close={close} /> : null}
    </Sheet>
  );
}

function Body({ s, sum, close }: { s: any; sum: Summary; close: () => void }) {
  const [shown, setShown] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShown(true), 120); return () => clearTimeout(t); }, []);
  const unit = S.unit;
  const d = E.planDay(s.day);
  const dv = sum.prev?.volume ? Math.round(((sum.volume - sum.prev.volume) / sum.prev.volume) * 100) : null;
  const lv = levelOf(sum.xp.total);
  const startPct = Math.max(0, (lv.into - sum.xp.gained) / lv.need);
  const v = (x: number) => (shown ? x : 0);
  const h = sum.health || {};
  let k = 0;
  return (
    <div className="sum">
      <Reveal i={k++}>
        <div className="eyebrow">{longDate(s.date)} · {d ? `${s.day} ${focusName(d)}` : s.day}</div>
        <h2 style={{ fontSize: 24, margin: "2px 0 12px" }}>{sum.prs.length ? `${sum.prs.length} ${sum.prs.length === 1 ? "récord" : "récords"} y ${sum.sets} series` : `Sesión completa · ${sum.sets} series`}</h2>
      </Reveal>
      <Reveal i={k++}>
        <div className="tiles">
          <div className="tile"><div className="n num">{sum.durationMin ? <><Num value={v(Math.floor(sum.durationMin / 60))} decimals={0} /><small> h </small><Num value={v(sum.durationMin % 60)} decimals={0} /><small> min</small></> : "–"}</div><div className="l">Duración{sum.durationMin && sum.durationMin <= 150 ? " · dentro de 2.5 h" : ""}</div></div>
          <div className="tile"><div className="n num"><Num value={v(sum.sets)} decimals={0} /><small> / {sum.planned}</small></div><div className="l">Series</div></div>
          <div className="tile"><div className="n num"><Num value={v(Math.round(E.toU(sum.volume, unit)))} decimals={0} group /><small> {unit}</small></div><div className="l">Volumen{dv != null ? ` · ${dv >= 0 ? "+" : ""}${dv}% vs ${shortDate(sum.prev!.date)}` : ""}</div></div>
          <div className="tile"><div className="n num">{sum.compared ? <><Num value={v(sum.better)} decimals={0} /><small> / {sum.compared}</small></> : "–"}</div><div className="l">Superaste la anterior</div></div>
        </div>
      </Reveal>

      <Reveal i={k++}>
        <div className="xpbar card pad" style={{ marginTop: 10 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <b className="num" style={{ fontSize: 20, color: "var(--accent)" }}>+<Num value={v(sum.xp.gained)} decimals={0} /> XP</b>
            <span className="lead" style={{ marginLeft: "auto" }}>Nivel {lv.level} · {levelTitle(lv.level)}</span>
          </div>
          <div className="meter" aria-hidden="true"><i style={{ width: `${(shown ? lv.pct : startPct) * 100}%` }} /></div>
          <div className="note num">{lv.into.toLocaleString("en-US")} / {lv.need.toLocaleString("en-US")} XP para el nivel {lv.level + 1}{sum.xp.streak ? ` · racha de ${sum.xp.streak} ${sum.xp.streak === 1 ? "semana" : "semanas"}` : ""}</div>
          {sum.xp.levelUp && <div className="rnote" style={{ color: "var(--accent)" }}><Icon n="spark" size="sm" />Subiste al nivel {sum.xp.level}.</div>}
        </div>
      </Reveal>

      {sum.prs.length > 0 && (
        <Reveal i={k++}>
          <h3 className="h">Récords</h3>
          <div className="card">{sum.prs.map((p) => <div className="list-row" key={p.key}><Icon n="spark" size="sm" /><span className="lb">{p.name}<small className="num">{p.label}</small></span></div>)}</div>
        </Reveal>
      )}

      <Reveal i={k++}>
        <h3 className="h">Ejercicio por ejercicio</h3>
        <div className="card">
          {sum.exercises.map((x) => {
            const [lab, cls] = RESULT[x.result];
            const w = x.did.length ? Math.max(...x.did.map((q) => q.w)) : 0;
            return (
              <div className="rec-row" key={x.key}>
                <div><b style={{ fontWeight: 560 }}>{x.name}</b> <span className={"pill " + cls}>{lab}</span>{x.pr ? <span className="pill up" style={{ marginLeft: 4 }}><Icon n="spark" size="xs" /></span> : null}</div>
                <div className="nx num">{x.bw ? "BW" : `${E.fmtW(w, x.unit)} ${x.unit}`}<small>{x.did.map((q) => q.r).join("·")}{x.did.some((q) => q.rir != null) ? ` · RIR ${x.did.map((q) => q.rir ?? "–").join("·")}` : ""}</small></div>
                <div className="why num">Objetivo {x.target.load != null && !x.bw ? `${E.fmtU(x.target.load, x.unit)} × ` : ""}{x.target.reps}{x.next ? ` → ${shortDate(x.next.date)}: ${x.next.load != null && !x.bw ? E.fmtU(x.next.load, x.unit) + " × " : ""}${x.next.reps}${x.next.status === "increase" ? " ↑" : ""}` : ""}</div>
              </div>
            );
          })}
        </div>
      </Reveal>

      {sum.unlocks.length > 0 && (
        <Reveal i={k++}>
          <div className="card pad" style={{ marginTop: 10, display: "flex", gap: 10 }}>
            <Icon n="arrow" />
            <div><b style={{ fontWeight: 560 }}>Desbloqueaste {sum.unlocks.length} {sum.unlocks.length === 1 ? "subida" : "subidas"} de carga</b><div className="lead">{sum.unlocks.join(", ")}. Aplican la próxima vez.</div></div>
          </div>
        </Reveal>
      )}

      {sum.projections.length > 0 && (
        <Reveal i={k++}>
          <h3 className="h">Proyección</h3>
          <div className="card">
            {sum.projections.map((p) => (
              <div className="rec-row" key={p.key}>
                <div><b style={{ fontWeight: 560 }}>{p.name}</b><div className="note num">+{E.fmtU(Math.round(p.perWeek * 10) / 10, p.unit)} {p.unit}/semana</div></div>
                <div className="nx num">{E.fmtU(Math.round(p.now * 10) / 10, p.unit)} → {E.fmtU(Math.round(p.at * 10) / 10, p.unit)} {p.unit}<small>e1RM al {shortDate(p.date)}</small></div>
              </div>
            ))}
          </div>
        </Reveal>
      )}

      <Reveal i={k++}>
        <h3 className="h">Contexto</h3>
        <div className="card">
          <div className="list-row"><Icon n="week" size="sm" /><span className="lb">Semana {sum.phase.week} de 6 · {sum.phase.name}<small>{sum.phase.week === 5 ? "La próxima es de descarga." : sum.phase.deload ? "Descarga: la mitad de las series." : ""}</small></span></div>
          {(sum.readiness || h.charge != null || h.sleepH != null) && (
            <div className="list-row"><Icon n="bolt" size="sm" /><span className="lb">Recuperación<small className="num">
              {[h.charge != null ? `HybridCharge ${h.charge}` : "", h.sleepH != null ? `sueño ${h.sleepH} h` : "", h.rhr != null ? `FC reposo ${h.rhr}` : "", h.hrv != null ? `VFC ${h.hrv} ms` : "",
                sum.readiness ? `sueño ${["mal", "normal", "bien"][sum.readiness.sleep]}, energía ${["baja", "normal", "alta"][sum.readiness.energy]}${sum.readiness.pain ? ", con molestias" : ""}` : ""].filter(Boolean).join(" · ")}
            </small></span></div>
          )}
          {sum.prev && <div className="list-row"><Icon n="cal" size="sm" /><span className="lb">Sesión anterior · {shortDate(sum.prev.date)}<small className="num">{sum.prev.sets} series · {Math.round(E.toU(sum.prev.volume, unit)).toLocaleString("en-US")} {unit}{sum.prev.durationMin ? ` · ${E.hm(sum.prev.durationMin)}` : ""}</small></span></div>}
        </div>
      </Reveal>

      <Reveal i={k++}>
        <div className="xact" style={{ marginTop: 16 }}>
          <button className="btn press" onClick={() => { close(); useUI.setState({ calMonth: s.date.slice(0, 7) }); go("calendario"); }}><Icon n="cal" size="sm" />Calendario</button>
          <button className="btn primary press" style={{ marginLeft: "auto" }} onClick={close}>Listo</button>
        </div>
        <div className="note" style={{ marginTop: 10 }}>{s.summary ? `Resumen guardado con la sesión · ${shortDate(String(s.summary.createdAt).slice(0, 10))}` : "Resumen calculado ahora: esta sesión es anterior a los resúmenes guardados."}</div>
      </Reveal>
    </div>
  );
}
