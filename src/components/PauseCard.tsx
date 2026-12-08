// Pause training (holidays, injury, travel): Inicio stops asking for sessions, nothing counts as missed and the
// streak waits. A pause of 14+ days restarts the cycle with adaptation and the first session back repeats the
// last loads. Past pauses stay in settings.pauses as history.
import { toast } from "sonner";
import { E, saveSettings, useApp } from "../lib/store";
import { shortDate, wdName } from "../lib/fmt";

export function PauseCard() {
  const settings = useApp((s) => s.settings);
  const today = E.todayIso();
  const list: any[] = Array.isArray(settings?.pauses) ? settings.pauses : [];
  const idx = list.findIndex((p) => p && p.until > today); // the current or next pause
  const cur = idx >= 0 ? list[idx] : null;
  const save = (p: any | null) => {
    const next = [...list];
    if (p) { if (idx >= 0) next[idx] = p; else next.push(p); } else if (idx >= 0) next.splice(idx, 1);
    return saveSettings({ pauses: next });
  };

  if (!cur)
    return (
      <div className="card">
        <div className="set-row">
          <div className="lb">Pausar el entrenamiento<small>Vacaciones, viaje o lesión: nada cuenta como perdido y la racha espera</small></div>
          <button className="btn sm press" onClick={() => { save({ from: today, until: E.addDays(today, 28), note: "" }); toast("Entrenamiento en pausa", { description: "Ajusta la fecha de regreso aquí" }); }}>Pausar</button>
        </div>
      </div>
    );

  const days = E.pauseDays(cur);
  const active = cur.from <= today;
  return (
    <div className="card pause-card">
      <div className="set-row">
        <div className="lb">{active ? "En pausa" : "Pausa programada"}<small>{days} días · regreso el {wdName(cur.until).toLowerCase()} {shortDate(cur.until)}</small></div>
      </div>
      <div className="set-row">
        <label className="lb" htmlFor="pz-from">Desde</label>
        <input id="pz-from" type="date" className="input pz-in" value={cur.from} max={E.addDays(cur.until, -1)} onChange={(e) => e.target.value && e.target.value < cur.until && save({ ...cur, from: e.target.value })} />
      </div>
      <div className="set-row">
        <label className="lb" htmlFor="pz-until">Regreso<small>Primer día de entrenamiento</small></label>
        <input id="pz-until" type="date" className="input pz-in" value={cur.until} min={E.addDays(cur.from, 1)} onChange={(e) => e.target.value && e.target.value > cur.from && save({ ...cur, until: e.target.value })} />
      </div>
      <div className="set-row">
        <label className="lb" htmlFor="pz-note">Motivo<small>Opcional</small></label>
        <input id="pz-note" className="input pz-in" placeholder="Vacaciones" defaultValue={cur.note || ""} maxLength={40} onBlur={(e) => e.target.value !== (cur.note || "") && save({ ...cur, note: e.target.value.trim() })} />
      </div>
      <p className="pz-hint">{days >= E.LONG_PAUSE
        ? "Al volver, el ciclo empieza de nuevo con una semana de adaptación (RIR +1) y la primera sesión de cada ejercicio repite la última carga."
        : "Pausa corta: el ciclo sigue donde iba."}</p>
      <div className="xact">
        {active
          ? <button className="btn sm press" onClick={() => { save({ ...cur, until: today }); toast("Pausa terminada", { description: "Hoy vuelves a entrenar" }); }}>Terminar hoy</button>
          : <button className="btn sm press" onClick={() => { save(null); toast("Pausa cancelada"); }}>Cancelar pausa</button>}
      </div>
    </div>
  );
}
