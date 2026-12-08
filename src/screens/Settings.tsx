import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { go } from "../lib/session";
import { exportBundle, importBundle, saveSettings, setPrefs, syncNow, useApp, type Accent } from "../lib/store";
import { repoInfo, ghMessage } from "../lib/github";
import { Icon, Seg, Switch } from "../components/ui";
import { ColorPicker } from "../components/ColorPicker";
import { PauseCard } from "../components/PauseCard";

const ACCENTS: [Accent, string, string, string][] = [
  ["indigo", "Indigo", "#4338CA", "#8C8EF7"], ["azul", "Azul", "#1D4ED8", "#7AA7FF"], ["teal", "Verde azulado", "#0F766E", "#4FD1C5"],
  ["ciruela", "Ciruela", "#86198F", "#E39BEA"], ["grafito", "Grafito", "#3F3F46", "#D4D4DC"],
];

let deferred: any = null;
addEventListener("beforeinstallprompt", (e: any) => { e.preventDefault(); deferred = e; });

export function Settings() {
  const prefs = useApp((s) => s.prefs);
  const settings = useApp((s) => s.settings);
  const sync = useApp((s) => s.sync);
  const sessions = useApp((s) => s.sessions);
  const dark = document.documentElement.dataset.theme === "dark";
  const fileRef = useRef<HTMLInputElement>(null);
  const [gh, setGh] = useState({ owner: prefs.gh?.owner || "L3MOYG", repo: prefs.gh?.repo || "training-data", token: prefs.gh?.token || "" });
  const [checking, setChecking] = useState(false);
  const [canInstall, setCanInstall] = useState(!!deferred);
  useEffect(() => {
    const f = () => setCanInstall(true);
    addEventListener("beforeinstallprompt", f);
    return () => removeEventListener("beforeinstallprompt", f);
  }, []);

  const connect = async () => {
    if (!gh.owner || !gh.repo || !gh.token) { toast("Completa usuario, repositorio y token"); return; }
    setChecking(true);
    try {
      const info = await repoInfo(gh);
      if (!info.push) throw Object.assign(new Error("sin permiso"), { status: 403 });
      setPrefs({ gh: { ...gh } });
      toast(info.private ? "Repositorio conectado" : "Conectado, pero el repositorio es público", { description: info.private ? "Sincronizando tus datos…" : "Hazlo privado en GitHub para proteger tus sesiones." });
      await syncNow(true);
    } catch (e: any) {
      toast("No pude conectar", { description: e?.status === 403 ? "El token no tiene permiso de escritura" : ghMessage(e) });
    }
    setChecking(false);
  };
  const doExport = () => {
    const b = exportBundle();
    const blob = new Blob([JSON.stringify(b, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `training-log-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const doImport = async (f: File) => {
    try {
      const b = JSON.parse(await f.text());
      await importBundle(b);
      toast("Respaldo importado", { description: `${b.sessions.length} sesiones` });
    } catch (e: any) {
      toast("No pude importar el archivo", { description: e?.message || "Formato no válido" });
    }
  };
  const lastSync = sync.at ? new Date(sync.at).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" }) : null;

  return (
    <div className="screen">
      <div className="sec">Apariencia</div>
      <div className="card">
        <div className="set-row"><div className="lb">Tema</div><div style={{ width: 210 }}><Seg label="Tema" value={prefs.theme} onChange={(v) => setPrefs({ theme: v })} options={[{ v: "system", label: "Sistema" }, { v: "light", label: "Claro" }, { v: "dark", label: "Oscuro" }]} /></div></div>
        <div className="set-row"><div className="lb">Acento</div>
          <div className="sw" role="group" aria-label="Color de acento">
            {ACCENTS.map(([k, label, l, d]) => <button key={k} className="press" aria-label={label} aria-pressed={prefs.accent === k} style={{ background: dark ? d : l }} onClick={() => setPrefs({ accent: k })} />)}
            <button className="press rgbsw" aria-label="Color personalizado (RGB)" aria-pressed={prefs.accent === "custom"} style={{ background: prefs.accent === "custom" ? prefs.colors.accent : undefined }} onClick={() => setPrefs({ accent: "custom" })} />
          </div>
        </div>
        <div className="set-row"><div className="lb">Densidad<small>Alto de cada serie</small></div><div style={{ width: 170 }}><Seg label="Densidad" value={prefs.density} onChange={(v) => setPrefs({ density: v })} options={[{ v: "comoda", label: "Cómoda" }, { v: "compacta", label: "Compacta" }]} /></div></div>
        <div className="set-row"><div className="lb">Cifras grandes<small>Carga en 52 px</small></div><Switch checked={prefs.big} onChange={(v) => setPrefs({ big: v })} label="Cifras grandes" /></div>
      </div>

      <div className="sec">Color personalizado</div>
      <div className="card pad">
        <div className="lead" style={{ marginBottom: 10 }}>Cualquier color en RGB o hex. {prefs.accent === "custom" ? "En uso como acento." : "Toca el último círculo de Acento para usarlo."}</div>
        <ColorPicker id="c-accent" label="Acento" value={prefs.colors.accent} fit={prefs.colors.fit} tint={prefs.colors.tint} hint="Botones, series hechas, gráficas" onChange={(hex) => setPrefs({ accent: "custom", colors: { ...prefs.colors, accent: hex } })} />
        <ColorPicker id="c-signal" label="Señal" value={prefs.colors.signal} fit={prefs.colors.fit} tint={prefs.colors.tint} hint="Bajar carga, descarga, avisos" onChange={(hex) => setPrefs({ accent: "custom", colors: { ...prefs.colors, signal: hex } })} />
        <div className="set-row" style={{ padding: "8px 0" }}><div className="lb">Teñir fondos y grises<small>Los neutros toman el tono de este color, con saturación baja</small></div><Switch checked={!!prefs.colors.tint} onChange={(v) => setPrefs({ colors: { ...prefs.colors, tint: v ? prefs.colors.tint || prefs.colors.accent : null } })} label="Teñir neutros" /></div>
        {prefs.colors.tint && <ColorPicker id="c-tint" label="Tono de los neutros" value={prefs.colors.tint} fit={false} tint={null} onChange={(hex) => setPrefs({ colors: { ...prefs.colors, tint: hex } })} />}
        <div className="set-row" style={{ padding: "8px 0" }}><div className="lb">Ajustar contraste automáticamente<small>Aclara u oscurece el color en cada tema hasta 4.5:1 para que el texto se lea</small></div><Switch checked={prefs.colors.fit} onChange={(v) => setPrefs({ colors: { ...prefs.colors, fit: v } })} label="Ajustar contraste" /></div>
        <div className="xact"><button className="btn sm press" onClick={() => setPrefs({ accent: "indigo", colors: { accent: "#6366F1", signal: "#D97706", tint: null, fit: true } })}>Restablecer colores</button></div>
      </div>

      <div className="sec">Pausa</div>
      <PauseCard />

      <div className="sec">Entrenamiento</div>
      <div className="card">
        <div className="set-row"><div className="lb">Unidad por defecto<small>Totales y ejercicios nuevos. Cada ejercicio puede tener la suya.</small></div><div style={{ width: 110 }}><Seg label="Unidad" value={settings.unit === "lb" ? "lb" : "kg"} onChange={(v) => saveSettings({ unit: v })} options={[{ v: "kg", label: "kg" }, { v: "lb", label: "lb" }]} /></div></div>
        <div className="set-row"><div className="lb">Registrar RIR por serie<small>El e1RM usa el RIR real cuando lo anotas</small></div><Switch checked={prefs.rir} onChange={(v) => setPrefs({ rir: v })} label="RIR por serie" /></div>
        <div className="set-row"><div className="lb">Calentamiento sugerido<small>40, 60 y 80% en los compuestos</small></div><Switch checked={prefs.warmup} onChange={(v) => setPrefs({ warmup: v })} label="Calentamiento" /></div>
        <div className="set-row"><div className="lb">Check-in de llegada<small>Solo sugiere RIR extra; nunca cambia cargas</small></div><Switch checked={prefs.readiness} onChange={(v) => setPrefs({ readiness: v })} label="Check-in" /></div>
        <div className="set-row"><div className="lb">Pantalla encendida en sesión</div><Switch checked={prefs.wake} onChange={(v) => setPrefs({ wake: v })} label="Pantalla encendida" /></div>
        <div className="set-row"><div className="lb">Vibración</div><Switch checked={prefs.haptics} onChange={(v) => setPrefs({ haptics: v })} label="Vibración" /></div>
      </div>

      <div className="sec">Sincronización con GitHub</div>
      <div className="card pad">
        <div className="lead" style={{ marginBottom: 10 }}>
          {prefs.gh?.token
            ? sync.status === "error" ? <span style={{ color: "var(--signal)" }}>{sync.msg}</span>
              : sync.status === "offline" ? "Sin conexión: los cambios se suben al volver la red."
              : `Conectado a ${prefs.gh.owner}/${prefs.gh.repo}${lastSync ? ` · última sincronización ${lastSync}` : ""}${sync.pending ? ` · ${sync.pending} pendientes` : ""}`
            : "Tus datos viven en este dispositivo. Conecta un repositorio privado para respaldarlos y que la revisión semanal los lea."}
        </div>
        <div className="form-grid">
          <label className="field" htmlFor="gh-owner">Usuario<input id="gh-owner" className="input" autoCapitalize="off" autoCorrect="off" value={gh.owner} onChange={(e) => setGh({ ...gh, owner: e.target.value.trim() })} /></label>
          <label className="field" htmlFor="gh-repo">Repositorio<input id="gh-repo" className="input" autoCapitalize="off" autoCorrect="off" value={gh.repo} onChange={(e) => setGh({ ...gh, repo: e.target.value.trim() })} /></label>
          <label className="field full" htmlFor="gh-token">Token de acceso (fine-grained, solo ese repo, Contents: read and write)
            <input id="gh-token" className="input" type="password" autoComplete="off" value={gh.token} placeholder="github_pat_…" onChange={(e) => setGh({ ...gh, token: e.target.value.trim() })} />
          </label>
        </div>
        <div className="xact" style={{ marginTop: 10 }}>
          <button className="btn primary press" disabled={checking} onClick={connect}>{checking ? "Comprobando…" : prefs.gh?.token ? "Guardar y sincronizar" : "Conectar"}</button>
          {prefs.gh?.token && <button className="btn press" onClick={() => syncNow(true).then(() => toast(useApp.getState().sync.status === "ok" ? "Sincronizado" : "No se pudo sincronizar"))}><Icon n="refresh" size="sm" />Sincronizar</button>}
          {prefs.gh?.token && <button className="btn ghost press" onClick={() => { setPrefs({ gh: undefined }); setGh({ ...gh, token: "" }); toast("Desconectado de GitHub"); }}>Desconectar</button>}
        </div>
        <div className="note" style={{ marginTop: 8 }}>El token se guarda solo en este dispositivo y únicamente se envía a api.github.com.</div>
      </div>

      <div className="sec">Respaldo</div>
      <div className="card">
        <button className="list-row press" onClick={doExport}><Icon n="download" /><span className="lb">Exportar respaldo<small>Plan, ajustes, {sessions.length} sesiones y revisiones en un JSON</small></span></button>
        <button className="list-row press" onClick={() => fileRef.current?.click()}><Icon n="upload" /><span className="lb">Importar respaldo<small>Reemplaza o añade documentos con el mismo nombre</small></span></button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
      </div>

      <div className="sec">App</div>
      <div className="card">
        <button className="list-row press" onClick={() => go("plan")}><Icon n="list" /><span className="lb">Plan de entrenamiento<small>Ejercicios, series, rangos, orden y peso corporal</small></span><Icon n="chevR" /></button>
        <button className="list-row press" onClick={() => go("semana")}><Icon n="week" /><span className="lb">Revisión semanal<small>Nota de Claude, series por músculo y cargas siguientes</small></span><Icon n="chevR" /></button>
        {canInstall && <button className="list-row press" onClick={async () => { await deferred?.prompt(); deferred = null; setCanInstall(false); }}><Icon n="download" /><span className="lb">Instalar en este teléfono<small>Se agrega al cajón de apps como una app nativa</small></span></button>}
        <div className="list-row"><span className="lb">Versión<small>v11 · compilada {__BUILD__.replace("T", " ")}</small></span><span className="v">{__PREVIEW__ ? "Vista previa" : "PWA"}</span></div>
      </div>
    </div>
  );
}
