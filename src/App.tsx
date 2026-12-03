import { lazy, Suspense, useEffect, useState } from "react";
import { Toaster, toast } from "sonner";
import { E, useApp } from "./lib/store";
import { go, saveSession, useUI, type Tab } from "./lib/session";
import { dayName, focusName, longDate } from "./lib/fmt";
import { Icon, Num, useWakeLock, haptic } from "./components/ui";
import { CommandMenu } from "./components/CommandMenu";
import { Today, useSession } from "./screens/Today";
const Progress = lazy(() => import("./screens/Progress").then((m) => ({ default: m.Progress })));
import { Week } from "./screens/Week";
import { Library, TechniqueOverlay } from "./screens/Library";
import { Home } from "./screens/Home";
import { Calendar } from "./screens/Calendar";
import { SessionSummary } from "./components/SessionSummary";
import { Reschedule } from "./components/Reschedule";
import { Plan } from "./screens/Plan";
import { Settings } from "./screens/Settings";
import { UpdatePrompt } from "./components/UpdatePrompt";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "inicio", label: "Inicio", icon: "home" },
  { id: "hoy", label: "Hoy", icon: "dumb" },
  { id: "calendario", label: "Calendario", icon: "cal" },
  { id: "progreso", label: "Progreso", icon: "chart" },
  { id: "biblioteca", label: "Biblioteca", icon: "book" },
];

export function App() {
  const ready = useApp((s) => s.ready);
  const tab = useUI((s) => s.tab);
  const vm = useSession();
  const live = !!vm && vm.done > 0 && vm.dirty;
  useWakeLock(live && tab === "hoy");

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); useUI.setState({ palette: true }); }
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, []);

  if (!ready) return <div className="app" />;
  return (
    <>
      <div className="app">
        <Header vm={vm} />
        <main>
          {tab === "inicio" && <Home />}
          {tab === "hoy" && <Today />}
          {tab === "calendario" && <Calendar />}
          {tab === "progreso" && <Suspense fallback={<div className="empty">Cargando…</div>}><Progress /></Suspense>}
          {tab === "semana" && <Week />}
          {tab === "biblioteca" && <Library />}
          {tab === "plan" && <Plan />}
          {tab === "ajustes" && <Settings />}
        </main>
      </div>
      <div className="dock">
        {tab === "hoy" && vm && <SaveBar vm={vm} />}
        <nav className="tabs" aria-label="Secciones">
          {TABS.map((t) => (
            <button key={t.id} className="press" aria-current={tab === t.id || (t.id === "inicio" && (tab === "semana" || tab === "plan")) ? "page" : undefined} onClick={() => go(t.id)}>
              <Icon n={t.icon} />
              {t.label}
            </button>
          ))}
        </nav>
      </div>
      <Toaster position="bottom-center" offset={tab === "hoy" ? 150 : 84} mobileOffset={tab === "hoy" ? 150 : 84} visibleToasts={3} gap={8} toastOptions={{ duration: 3200 }} />
      <CommandMenu />
      <TechniqueOverlay />
      <SessionSummary />
      <Reschedule />
      <UpdatePrompt />
    </>
  );
}

function Header({ vm }: { vm: ReturnType<typeof useSession> }) {
  const tab = useUI((s) => s.tab);
  const sync = useApp((s) => s.sync);
  const [, tick] = useState(0);
  const startedAt = vm?.entry.startedAt;
  const live = !!vm && vm.done > 0 && vm.dirty && startedAt;
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [live]);

  let eyebrow = "", title = "";
  if (tab === "inicio") { const hr = new Date().getHours(); eyebrow = longDate(E.todayIso()); title = hr < 12 ? "Buenos días" : hr < 19 ? "Buenas tardes" : "Buenas noches"; }
  else if (tab === "calendario") { eyebrow = "Sesiones, récords y recuperación"; title = "Calendario"; }
  else if (tab === "hoy" && vm) { eyebrow = longDate(vm.date); title = `${vm.day} · ${focusName(vm.dayP)}`; }
  else if (tab === "hoy") { eyebrow = "Training Log"; title = "Hoy"; }
  else if (tab === "progreso") { eyebrow = "Fuerza y volumen"; title = "Progreso"; }
  else if (tab === "semana") { eyebrow = "Revisión y próximas cargas"; title = "Semana"; }
  else if (tab === "biblioteca") { eyebrow = "Técnica y evidencia"; title = "Biblioteca"; }
  else if (tab === "plan") { eyebrow = "Bloque actual · 6 semanas"; title = "Plan"; }
  else { eyebrow = "Training Log v11"; title = "Ajustes"; }

  const elapsed = live ? Math.max(0, Math.floor((Date.now() - Date.parse(startedAt!)) / 1000)) : 0;
  const syncChip =
    sync.status === "off" ? { c: "", icon: "cloudOff", t: "Solo en este dispositivo" }
    : sync.status === "syncing" ? { c: "", icon: "refresh", t: "Sincronizando" }
    : sync.status === "ok" ? { c: "", icon: "cloud", t: sync.pending ? `${sync.pending} sin subir` : "Sincronizado" }
    : sync.status === "offline" ? { c: "sig", icon: "cloudOff", t: sync.pending ? `Sin conexión · ${sync.pending} pendientes` : "Sin conexión" }
    : sync.status === "error" ? { c: "sig", icon: "warn", t: "Error de sincronización" }
    : { c: "", icon: "cloud", t: "Guardado local" };

  return (
    <header className="top">
      <div className="row">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="eyebrow">{eyebrow}</div>
          <h1 className="title">{title}</h1>
        </div>
        <button className="iconbtn press" aria-label="Buscar (⌘K)" onClick={() => useUI.setState({ palette: true })}><Icon n="search" /></button>
        <button className="iconbtn press" aria-label="Ajustes" onClick={() => go("ajustes")}>
          <Icon n="gear" />
          {sync.status === "error" ? <span className="badge" style={{ background: "var(--signal)" }} /> : null}
        </button>
      </div>
      {tab === "hoy" && vm && (
        <>
          <div className="chips">
            <span className={"chip" + (vm.ph.deload ? " sig" : " acc")}>Semana {vm.ph.week} de 6 · {vm.ph.name}</span>
            <span className="chip num"><Icon n="clock" size="xs" />{live ? `${E.mmss(elapsed)} en sesión` : `≈${E.hm(E.estMinutes(vm.exs, vm.recs))}`}</span>
            <button className={"chip press " + syncChip.c} onClick={() => go("ajustes")}><Icon n={syncChip.icon} size="xs" />{syncChip.t}</button>
          </div>
          <div className="progbar" aria-hidden="true"><i style={{ width: `${vm.total ? (vm.done / vm.total) * 100 : 0}%` }} /></div>
        </>
      )}
    </header>
  );
}

function SaveBar({ vm }: { vm: NonNullable<ReturnType<typeof useSession>> }) {
  const [busy, setBusy] = useState(false);
  const unit = useApp((s) => (s.settings.unit === "lb" ? "lb" : "kg"));
  const ready = vm.dirty && vm.total > 0 && vm.done === vm.total;
  const saved = !!vm.saved && !vm.dirty;
  const onSave = async () => {
    setBusy(true);
    const err = await saveSession();
    setBusy(false);
    if (err) toast(err);
    else { haptic([10, 40, 10]); toast("Sesión guardada", { description: `${vm.done} series · ${Math.round(E.toU(vm.vol)).toLocaleString("en-US")} ${unit}`, icon: <Icon n="check" size="sm" /> }); scrollTo({ top: 0, behavior: "smooth" }); }
  };
  return (
    <div className="savebar">
      <div className="st">
        <b className="num" aria-label={`${vm.done}/${vm.total}`} data-count={`${vm.done}/${vm.total}`}><Num value={vm.done} decimals={0} />/{vm.total}</b> series{vm.prs ? <> · <span style={{ color: "var(--accent)" }}>{vm.prs} récord{vm.prs > 1 ? "s" : ""}</span></> : null}
        <br />
        <span className="num">Volumen <Num value={Math.round(E.toU(vm.vol, unit))} decimals={0} group /> {unit}</span>
      </div>
      <button className={"btn primary press" + (ready ? " ready" : "")} disabled={busy || (!vm.dirty && saved) || vm.done === 0} onClick={onSave}>
        {saved ? "Guardada" : busy ? "Guardando…" : "Guardar sesión"}
      </button>
    </div>
  );
}
