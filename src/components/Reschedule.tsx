// The week's schedule: move a session to another day of the same week. The plan (A Mon, B Wed, C Fri) never changes;
// only this week's slot does, and next week starts from the plan again.
import { toast } from "sonner";
import { E, S, useApp } from "../lib/store";
import { moveSlots, useUI } from "../lib/session";
import { focusName, shortDate, wdName } from "../lib/fmt";
import { Icon, Sheet, haptic } from "./ui";

const WD = ["L", "M", "M", "J", "V", "S", "D"];

export function Reschedule() {
  const open = useUI((s) => s.sched);
  useApp((s) => s.rev);
  const close = () => useUI.setState({ sched: false });
  if (!S.plan) return null;
  const today = E.todayIso(), mon = E.thisMonday();
  const ph = E.phaseOf(mon);
  const days = Array.from({ length: 7 }, (_, i) => E.addDays(mon, i));
  const sched = E.weekSchedule(mon);
  const byPlan = S.plan.days.map((d: any) => sched.find((x: any) => x.day === d.id)).filter(Boolean);
  const anyMoved = sched.some((x: any) => !x.session && x.moved);

  const pick = (x: any, date: string) => {
    if (x.session || date === x.date) return;
    haptic(8);
    moveSlots(mon, { [x.day]: date });
    toast(date === x.planned ? `${x.day} vuelve al ${wdName(date).toLowerCase()}` : `${x.day} pasa al ${wdName(date).toLowerCase()} ${E.parseIso(date).getDate()}`, { description: "Solo esta semana · el plan no cambia" });
  };

  return (
    <Sheet open={open} onClose={close} title="Reprogramar la semana">
      <h2>Esta semana</h2>
      <div className="sub">Semana {ph.week} de 6 · {E.fmtRange(mon)}. Mueve una sesión a otro día; solo cambia esta semana, el plan base sigue igual.</div>
      <div className="rs">
        {byPlan.map((x: any) => {
          const same = sched.filter((y: any) => y.day !== x.day && y.date === x.date).map((y: any) => y.day);
          const status = x.session ? `Hecha · ${wdName(x.date, true)} ${E.parseIso(x.date).getDate()}`
            : x.date < today ? "Pendiente"
            : x.moved ? `Movida · plan: ${wdName(x.planned, true)} ${E.parseIso(x.planned).getDate()}`
            : "Según el plan";
          return (
            <div className="rs-row" key={x.day}>
              <div className="rs-h">
                <span className="rs-l">{x.day}</span>
                <span className="rs-f">{focusName(x.d)}</span>
                <span className={"rs-s" + (x.session ? " done" : x.date < today ? " sig" : x.moved ? " acc" : "")}>{x.session && <Icon n="check" size="xs" />}{status}</span>
              </div>
              <div className="rs-days" role="radiogroup" aria-label={`Día de la sesión ${x.day}`}>
                {days.map((d, i) => {
                  const on = d === x.date;
                  const dis = !!x.session || (d < today && !on);
                  return (
                    <button key={d} type="button" role="radio" aria-checked={on} disabled={dis}
                      aria-label={`${wdName(d)} ${shortDate(d)}${d === x.planned ? " (plan)" : ""}`}
                      className={"rs-d press" + (on ? " on" : "") + (d === x.planned ? " plan" : "") + (d === today ? " today" : "")}
                      onClick={() => pick(x, d)}>
                      <span className="w">{WD[i]}</span><span className="n num">{E.parseIso(d).getDate()}</span>
                    </button>
                  );
                })}
              </div>
              {same.length > 0 && !x.session && <div className="rs-warn">Mismo día que {same.join(" y ")}</div>}
            </div>
          );
        })}
      </div>
      <div className="rs-legend"><span className="dotp" /> Día del plan</div>
      {anyMoved && (
        <button className="btn wide press" style={{ marginTop: 14 }} onClick={() => {
          const back: Record<string, null> = {};
          sched.forEach((x: any) => { if (!x.session && x.moved) back[x.day] = null; });
          moveSlots(mon, back); toast("Semana restablecida al plan");
        }}>Restablecer al plan</button>
      )}
      <button className="btn primary wide press" style={{ marginTop: 10 }} onClick={close}>Listo</button>
    </Sheet>
  );
}
