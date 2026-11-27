import { Command } from "cmdk";
import { useEffect } from "react";
import { toast } from "sonner";
import { E, S, setPrefs, syncNow, useApp } from "../lib/store";
import { currentDayDate, go, logExs, buildEntry, groupIdx, setExUnit, useUI } from "../lib/session";
import { dayName, focusName, shortDate } from "../lib/fmt";
import { Icon } from "./ui";

// One field for every jump: today's exercises, any exercise's progress or technique, past sessions, actions.
export function CommandMenu() {
  const open = useUI((s) => s.palette);
  const sessions = useApp((s) => s.sessions);
  const prefs = useApp((s) => s.prefs);
  useApp((s) => s.rev);
  const close = () => useUI.setState({ palette: false });
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [open]);
  if (!open) return null;
  if (!S.plan) return null;

  const { day, date } = currentDayDate();
  const b = buildEntry(day, date);
  const exs = b ? logExs(day, b.entry) : [];
  const all = E.allExercises();
  const run = (fn: () => void) => { close(); setTimeout(fn, 10); };
  const openToday = (i: number) => {
    go("hoy");
    useUI.setState({ open: groupIdx(exs, i) });
    setTimeout(() => document.getElementById("xh-" + i)?.scrollIntoView({ block: "start", behavior: "smooth" }), 80);
  };

  return (
    <div className="cmd-wrap" role="dialog" aria-modal="true" aria-label="Buscar">
      <div className="cmd-scrim" onClick={close} />
      <Command label="Buscar" loop>
        <div className="cmd-in">
          <Icon n="search" />
          <Command.Input autoFocus placeholder="Ejercicio, sesión o acción" />
          <kbd>Esc</kbd>
        </div>
        <Command.List>
          <Command.Empty>Sin resultados.</Command.Empty>
          <Command.Group heading={`Hoy · ${day}`}>
            {exs.map((ex: any, i: number) => (
              <Command.Item key={"t" + i} value={`hoy ${ex.name} ${ex.ss}`} onSelect={() => run(() => openToday(i))}>
                <Icon n="dumb" />{ex.name}<small className="mono">{ex.ss || "—"}</small>
              </Command.Item>
            ))}
          </Command.Group>
          <Command.Group heading="Progreso y técnica">
            {all.map((ex: any) => (
              <Command.Item key={"p" + ex.key} value={`progreso ${ex.name}`} onSelect={() => run(() => { useUI.setState({ progressKey: ex.key }); go("progreso"); })}>
                <Icon n="chart" />{ex.name}<small>Progreso</small>
              </Command.Item>
            ))}
            {all.map((ex: any) => (
              <Command.Item key={"l" + ex.key} value={`tecnica biblioteca ${ex.name}`} onSelect={() => run(() => { useUI.setState({ libKey: ex.key }); go("biblioteca"); })}>
                <Icon n="book" />{ex.name}<small>Técnica</small>
              </Command.Item>
            ))}
          </Command.Group>
          <Command.Group heading="Sesiones">
            {sessions.slice(0, 12).map((s: any) => {
              const d = E.planDay(s.day);
              return (
                <Command.Item key={s.id} value={`sesion ${s.date} ${s.day} ${d?.label || ""}`} onSelect={() => run(() => { useUI.setState({ day: s.day, date: s.date, open: [] }); go("hoy"); })}>
                  <Icon n="cal" />{dayName(d)} {shortDate(s.date)} · {s.day} {focusName(d)}<small className="num">{s.totals?.sets || 0} series</small>
                </Command.Item>
              );
            })}
          </Command.Group>
          <Command.Group heading="Acciones">
            {exs.map((ex: any) => {
              const u = E.uOf(ex.key), to = u === "kg" ? "lb" : "kg";
              if (E.isBW(ex)) return null;
              return (
                <Command.Item key={"u" + ex.key} value={`unidad ${to} ${ex.name}`} onSelect={() => run(async () => { await setExUnit(ex.key, to); toast(`${ex.name} ahora en ${to}`, { description: "Solo este ejercicio", action: { label: "Deshacer", onClick: () => setExUnit(ex.key, u) } }); })}>
                  <Icon n="swap" />Usar {to} en {ex.name}
                </Command.Item>
              );
            })}
            <Command.Item value="revision semana claude" onSelect={() => run(() => go("semana"))}><Icon n="week" />Ver la revisión de la semana</Command.Item>
            <Command.Item value="tema oscuro claro" onSelect={() => run(() => setPrefs({ theme: document.documentElement.dataset.theme === "dark" ? "light" : "dark" }))}><Icon n="moon" />Cambiar a tema {document.documentElement.dataset.theme === "dark" ? "claro" : "oscuro"}</Command.Item>
            {prefs.gh?.token ? <Command.Item value="sincronizar github" onSelect={() => run(() => syncNow(true).then(() => toast("Sincronización completa")))}><Icon n="refresh" />Sincronizar ahora</Command.Item> : null}
            <Command.Item value="plan editar rutina" onSelect={() => run(() => go("plan"))}><Icon n="list" />Editar el plan</Command.Item>
            <Command.Item value="ajustes respaldo exportar" onSelect={() => run(() => go("ajustes"))}><Icon n="gear" />Ajustes y respaldo</Command.Item>
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}
