import { useEffect, useState } from "react";
import { DndContext, PointerSensor, KeyboardSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "sonner";
import { E, S, saveDoc, saveSettings, useApp } from "../lib/store";
import { setExUnit } from "../lib/session";
import { dayName, focusName, GROUP_ES, TYPE_ES } from "../lib/fmt";
import { Figure, Icon, Seg, Sheet } from "../components/ui";

const GROUPS = ["Chest", "Back", "Shoulders", "Biceps", "Triceps", "Quads", "Hamstrings", "Glutes", "Calves", "Core"];
const slug = (s: string) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "exercise";

export function Plan() {
  const plan = useApp((s) => s.plan);
  const settings = useApp((s) => s.settings);
  const [draft, setDraft] = useState<any>(null);
  const [dayId, setDayId] = useState<string | null>(null);
  const [edit, setEdit] = useState<number | null>(null);
  useEffect(() => { if (plan && !draft) setDraft(JSON.parse(JSON.stringify(plan))); }, [plan]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  if (!plan || !draft) return <div className="screen"><div className="empty">Sin plan cargado.</div></div>;
  const dirty = JSON.stringify(draft) !== JSON.stringify(plan);
  const d = draft.days.find((x: any) => x.id === (dayId || E.defaultDay())) || draft.days[0];
  const upd = (fn: (p: any) => void) => { const n = JSON.parse(JSON.stringify(draft)); fn(n); setDraft(n); };
  const dd = (p: any) => p.days.find((x: any) => x.id === d.id);
  const ids = d.exercises.map((e: any, k: number) => e.key + "@" + k);
  const onDragEnd = (ev: DragEndEvent) => {
    if (!ev.over || ev.active.id === ev.over.id) return;
    const a = ids.indexOf(ev.active.id as string), b = ids.indexOf(ev.over.id as string);
    upd((p) => { const day = dd(p); day.exercises = arrayMove(day.exercises, a, b); });
  };
  const save = async () => {
    const n = JSON.parse(JSON.stringify(draft));
    n.days.forEach((day: any) => day.exercises.forEach((e: any) => {
      e.sets = Math.max(1, Number(e.sets) || 1); e.inc = Number(e.inc) || 0;
      if (e.incLb != null && e.incLb !== "") e.incLb = Number(e.incLb) || 0;
      if (!e.key) e.key = slug(e.name);
    }));
    n.version = (Number(plan.version) || 0) + 1;
    await saveDoc("plan", n);
    setDraft(n);
    toast("Plan guardado", { description: "Los cambios aplican a las próximas sesiones." });
  };
  const sets = d.exercises.reduce((a: number, e: any) => a + (Number(e.sets) || 0), 0);

  return (
    <div className="screen">
      <Seg label="Día" tall value={d.id} onChange={(v) => setDayId(v)} options={draft.days.map((x: any) => ({ v: x.id, label: <><span>{x.id} · {dayName(x).slice(0, 3)}</span><small>{focusName(x)}</small></> }))} />
      <div className="sec"><span className="grow">{d.exercises.length} ejercicios · {sets} series · ≈{E.hm(E.estMinutes(d.exercises.map((e: any) => E.resolveEx(e))))}</span></div>
      <div className="card" style={{ overflow: "hidden" }}>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            {d.exercises.map((e: any, k: number) => <Row key={ids[k]} id={ids[k]} e={e} onEdit={() => setEdit(k)} />)}
          </SortableContext>
        </DndContext>
      </div>
      <button className="btn wide press" onClick={() => { upd((p) => dd(p).exercises.push({ key: "new-" + Date.now().toString(36), name: "Nuevo ejercicio", group: "Chest", type: "Isolation", sets: 3, reps: "10–15", rir: "1", rest: "60 s", inc: 1, note: "", ss: "" })); setEdit(d.exercises.length); }}>
        <Icon n="plus" />Añadir ejercicio
      </button>

      <div className="sec">Datos personales</div>
      <div className="card">
        <div className="set-row">
          <div className="lb">Peso corporal<small>Dimensiona los saltos con lastre (dominadas, fondos, reverse crunch)</small></div>
          <input className="input num" style={{ width: 96 }} id="bodyweight" type="number" inputMode="decimal" min={30} max={250} step={0.5}
            defaultValue={settings.bodyweight ? E.fmtU(E.toU(Number(settings.bodyweight))) : ""} placeholder={E.fmtU(E.toU(75))}
            onBlur={(ev) => { const v = Number(ev.target.value); saveSettings({ bodyweight: v > 0 ? Math.round(E.fromU(v) * 10) / 10 : null }); }} aria-label="Peso corporal" />
          <span className="lead">{S.unit}</span>
        </div>
      </div>
      <div className="note" style={{ margin: "10px 4px" }}>Los cambios aplican a sesiones futuras. El historial conserva sus números; renombrar un ejercicio mantiene su historia. Arrastra el asa para reordenar.</div>
      {dirty && (
        <div className="savebar" style={{ position: "sticky", bottom: "calc(var(--tab-h) + 12px + env(safe-area-inset-bottom))", width: "100%" }}>
          <div className="st">Cambios sin guardar</div>
          <button className="btn sm press" onClick={() => setDraft(JSON.parse(JSON.stringify(plan)))}>Descartar</button>
          <button className="btn primary press" onClick={save}>Guardar plan</button>
        </div>
      )}
      <Editor open={edit != null} e={edit != null ? d.exercises[edit] : null} onClose={() => setEdit(null)}
        onChange={(patch) => upd((p) => { const ex = dd(p).exercises[edit!]; Object.assign(ex, patch); if (patch.name && String(ex.key).startsWith("new-")) ex.key = slug(patch.name) + "-" + ex.key.slice(4); })}
        onDelete={() => { upd((p) => dd(p).exercises.splice(edit!, 1)); setEdit(null); }} />
    </div>
  );
}

function Row({ id, e, onEdit }: { id: string; e: any; onEdit: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div ref={setNodeRef} className={"pr-row" + (isDragging ? " dragging" : "")} style={{ transform: CSS.Transform.toString(transform), transition }}>
      <button className="grip" aria-label={`Reordenar ${e.name}`} {...attributes} {...listeners}><Icon n="grip" /></button>
      <span className="xicon" style={{ width: 36, height: 36 }}><Figure k={E.resolveEx(e).key} /></span>
      <button className="exn" style={{ textAlign: "left" }} onClick={onEdit}>
        <b>{e.ss ? <span className="ss">{e.ss}</span> : null}{e.name}</b>
        <span className="sub num">{e.sets} × {e.reps} · RIR {e.rir || "–"}{e.rest ? ` · ${e.rest}` : ""} · {E.hasVar(e) ? "variantes" : E.isBW(e) ? "peso corporal" : E.uOf(e.key)}</span>
      </button>
      <button className="iconbtn press" aria-label={`Editar ${e.name}`} onClick={onEdit}><Icon n="chevR" /></button>
    </div>
  );
}

function Editor({ open, e, onClose, onChange, onDelete }: { open: boolean; e: any; onClose: () => void; onChange: (p: any) => void; onDelete: () => void }) {
  const [ask, setAsk] = useState(false);
  useEffect(() => setAsk(false), [open]);
  const loadType = e ? (E.isBW(e) ? "bodyweight" : E.isAdded(e) ? "added" : "weight") : "weight";
  const u = e ? E.uOf(e.key) : "kg";
  const field = (id: string, label: string, el: any, full = false) => <label className={"field" + (full ? " full" : "")} htmlFor={id}>{label}{el}</label>;
  return (
    <Sheet open={open} onClose={onClose} title={e?.name || "Ejercicio"}>
      {e && (
        <>
          <h2>{e.name}</h2>
          <div className="sub">{GROUP_ES[e.group]} · {TYPE_ES[e.type]}</div>
          <div className="form-grid">
            {field("pe-name", "Nombre", <input id="pe-name" className="input" value={e.name} onChange={(x) => onChange({ name: x.target.value })} />, true)}
            {field("pe-ss", "Superserie", <input id="pe-ss" className="input" value={e.ss || ""} placeholder="A1" onChange={(x) => onChange({ ss: x.target.value })} />)}
            {field("pe-group", "Músculo", <select id="pe-group" className="input" value={e.group} onChange={(x) => onChange({ group: x.target.value })}>{GROUPS.map((g) => <option key={g} value={g}>{GROUP_ES[g]}</option>)}</select>)}
            {field("pe-type", "Tipo", <select id="pe-type" className="input" value={e.type} onChange={(x) => onChange({ type: x.target.value })}><option value="Compound">Compuesto</option><option value="Isolation">Aislamiento</option></select>)}
            {field("pe-load", "Carga", <select id="pe-load" className="input" value={loadType} onChange={(x) => onChange({ load: x.target.value })}><option value="weight">Peso</option><option value="added">Lastre sobre el cuerpo</option><option value="bodyweight">Peso corporal</option></select>)}
            {field("pe-sets", "Series", <input id="pe-sets" className="input num" type="number" inputMode="numeric" min={1} max={10} value={e.sets} onChange={(x) => onChange({ sets: x.target.value })} />)}
            {field("pe-reps", "Reps", <input id="pe-reps" className="input num" value={e.reps} onChange={(x) => onChange({ reps: x.target.value })} />)}
            {field("pe-rir", "RIR", <input id="pe-rir" className="input num" value={e.rir || ""} onChange={(x) => onChange({ rir: x.target.value })} />)}
            {field("pe-rest", "Descanso", <input id="pe-rest" className="input" value={e.rest || ""} onChange={(x) => onChange({ rest: x.target.value })} />)}
            {!E.hasVar(e) && field("pe-unit", "Unidad", <select id="pe-unit" className="input" value={u} onChange={(x) => setExUnit(e.key, x.target.value as any)}><option>kg</option><option>lb</option></select>)}
            {!E.hasVar(e) && field("pe-inc", `Incremento (${u})`, <input id="pe-inc" className="input num" type="number" inputMode="decimal" step="any" min={0} value={u === "kg" ? e.inc : E.incU(e, "lb")} onChange={(x) => onChange(u === "kg" ? { inc: x.target.value } : { incLb: x.target.value })} />)}
            {loadType === "added" && field("pe-bw", "Fracción del peso corporal", <input id="pe-bw" className="input num" type="number" inputMode="decimal" step={0.05} min={0} max={1} value={e.bwShare ?? ""} placeholder="1" onChange={(x) => onChange({ bwShare: x.target.value === "" ? undefined : Number(x.target.value) })} />)}
            {field("pe-note", "Notas", <textarea id="pe-note" className="input" style={{ height: 72, paddingTop: 10 }} value={e.note || ""} onChange={(x) => onChange({ note: x.target.value })} />, true)}
          </div>
          {E.hasVar(e) && <div className="note" style={{ marginTop: 8 }}>Variantes: {e.variants.map((v: any) => v.name).join(" · ")}. Elige una en Hoy; cada una conserva su historia, unidad e incremento.</div>}
          <div className="xact" style={{ marginTop: 14 }}>
            {!ask ? <button className="btn sm danger press" onClick={() => setAsk(true)}><Icon n="trash" size="sm" />Quitar del día</button>
              : <><button className="btn sm danger press" onClick={onDelete}>Quitar</button><button className="btn sm press" onClick={() => setAsk(false)}>Conservar</button></>}
            <button className="btn primary press" style={{ marginLeft: "auto" }} onClick={onClose}>Listo</button>
          </div>
        </>
      )}
    </Sheet>
  );
}
