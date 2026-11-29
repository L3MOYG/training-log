import { useEffect, useState } from "react";
import { Slider } from "@base-ui/react/slider";
import { parseColor, preview, toHex, type RGB } from "../lib/color";

const CH: [string, string][] = [["R", "#E5484D"], ["G", "#30A46C"], ["B", "#3E63DD"]];

// RGB / hex picker with live preview of what the colour becomes in each theme and its contrast.
export function ColorPicker({ id, label, value, onChange, fit, tint, hint }: { id: string; label: string; value: string; onChange: (hex: string) => void; fit: boolean; tint: string | null; hint?: string }) {
  const rgb = parseColor(value) || ([99, 102, 241] as RGB);
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const set = (c: RGB) => onChange(toHex(c));
  const pv = preview(value, fit, tint);
  return (
    <div className="cpick">
      <div className="cphead">
        <label className="cpswatch" style={{ background: value }} title="Abrir selector del sistema">
          <input type="color" value={toHex(rgb).toLowerCase()} onChange={(e) => onChange(e.target.value.toUpperCase())} aria-label={`${label}: selector del sistema`} />
        </label>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b style={{ fontWeight: 560 }}>{label}</b>
          {hint && <div className="note">{hint}</div>}
        </div>
        <input id={id} className="input mono" style={{ width: 120, textTransform: "uppercase" }} value={text} spellCheck={false} autoCapitalize="off" aria-label={`${label} en hex o rgb`}
          onChange={(e) => { setText(e.target.value); const c = parseColor(e.target.value); if (c) set(c); }}
          onBlur={() => setText(value)} placeholder="#RRGGBB" />
      </div>
      {CH.map(([n, col], i) => (
        <Slider.Root key={n} className="cslider" value={rgb[i]} min={0} max={255} step={1} onValueChange={(v) => { const c = [...rgb] as RGB; c[i] = v as number; set(c); }} aria-label={`${label}: ${n}`}>
          <span className="cl">{n}</span>
          <Slider.Control className="cctrl">
            <Slider.Track className="ctrack" style={{ background: `linear-gradient(90deg, ${toHex(rgb.map((x, k) => (k === i ? 0 : x)) as RGB)}, ${toHex(rgb.map((x, k) => (k === i ? 255 : x)) as RGB)})` }}>
              <Slider.Thumb className="cthumb" style={{ borderColor: col }} getAriaLabel={() => `${label} ${n}`} />
            </Slider.Track>
          </Slider.Control>
          <span className="cv num">{rgb[i]}</span>
        </Slider.Root>
      ))}
      {pv && (
        <div className="cpv">
          {(["dark", "light"] as const).map((t) => (
            <div key={t} className="cpvbox" style={{ background: pv[t].bg }}>
              <span className="dotc" style={{ background: pv[t].hex }} />
              <span style={{ color: pv[t].hex, fontWeight: 600 }}>{t === "dark" ? "Oscuro" : "Claro"}</span>
              <span className="num" style={{ color: pv[t].ratio >= 4.5 ? (t === "dark" ? "#9C9CB0" : "#5E5E76") : "#E5484D", fontSize: 11, marginLeft: "auto" }}>
                {pv[t].hex} · {pv[t].ratio}:1{pv[t].ratio < 4.5 ? " bajo" : ""}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
