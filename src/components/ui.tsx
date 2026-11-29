import { useEffect, useRef, type ReactNode } from "react";
import NumberFlow from "@number-flow/react";
import { Drawer } from "@base-ui/react/drawer";
import { Switch as BSwitch } from "@base-ui/react/switch";
import { RIG, GR_RE, iconVB, poseAt } from "../engine/figures.js";
import { useApp } from "../lib/store";

/* ---------- icons (stroke, 24px grid) ---------- */
const P: Record<string, ReactNode> = {
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  home: <><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M10 21v-6h4v6" /></>,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  check: <path d="M20 6 9 17l-5-5" />,
  chev: <path d="m6 9 6 6 6-6" />,
  chevR: <path d="m9 6 6 6-6 6" />,
  chevL: <path d="m15 6-6 6 6 6" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 16v-4M12 8h.01" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  grip: <><circle cx="9" cy="6" r="1" /><circle cx="15" cy="6" r="1" /><circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="9" cy="18" r="1" /><circle cx="15" cy="18" r="1" /></>,
  spark: <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />,
  flame: <path d="M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8Z" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  swap: <path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" />,
  cal: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></>,
  dumb: <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />,
  chart: <><path d="M3 3v18h18" /><path d="m7 15 4-4 3 3 5-6" /></>,
  list: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  book: <><path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2.5z" /><path d="M8 7h7" /></>,
  week: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 14h2M8 17h2M14 14h2" /></>,
  sliders: <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  cloud: <path d="M17.5 19H7a5 5 0 1 1 1-9.9A6 6 0 0 1 19.5 11a4 4 0 0 1-2 8Z" />,
  cloudOff: <><path d="M2 2l20 20" /><path d="M5.8 9.2A5 5 0 0 0 7 19h10.5M19.9 16.6A4 4 0 0 0 17 11a6 6 0 0 0-8.1-3.6" /></>,
  warn: <><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></>,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  play: <path d="M7 5l12 7-12 7z" />,
  pause: <><path d="M7 5v14M17 5v14" /></>,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  download: <path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14" />,
  upload: <path d="M12 21V9m0 0-4 4m4-4 4 4M5 3h14" />,
  refresh: <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />,
  bolt: <path d="M13 2 4 14h7l-1 8 9-12h-7z" />,
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />,
  note: <><path d="M5 4h14v12l-4 4H5z" /><path d="M9 9h6M9 13h4" /></>,
  slow: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" /></>,
};
export function Icon({ n, size }: { n: string; size?: "sm" | "xs" }) {
  return (
    <svg className={"i" + (size ? " " + size : "")} viewBox="0 0 24 24" aria-hidden="true">
      {P[n]}
    </svg>
  );
}

/* ---------- animated numbers (NumberFlow) ---------- */
export function Num({ value, decimals = 2, suffix, prefix, group = false }: { value: number; decimals?: number; suffix?: string; prefix?: string; group?: boolean }) {
  return (
    <NumberFlow
      value={Number.isFinite(value) ? value : 0}
      format={{ maximumFractionDigits: decimals, useGrouping: group }}
      locales="en-US"
      suffix={suffix}
      prefix={prefix}
      transformTiming={{ duration: 450, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }}
      spinTiming={{ duration: 450, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }}
    />
  );
}

/* ---------- switch (Base UI) ---------- */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <BSwitch.Root className="switch" checked={checked} onCheckedChange={(v) => onChange(!!v)} aria-label={label}>
      <BSwitch.Thumb className="thumb" />
    </BSwitch.Root>
  );
}

/* ---------- segmented control ---------- */
export function Seg<T extends string | number>({ value, options, onChange, label, tall }: { value: T; options: { v: T; label: ReactNode }[]; onChange: (v: T) => void; label: string; tall?: boolean }) {
  return (
    <div className={"seg" + (tall ? " tall" : "")} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} type="button" className="press" aria-pressed={o.v === value} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- bottom sheet (Base UI Drawer: swipe to dismiss, iOS sheet curve) ---------- */
export function Sheet({ open, onClose, title, children, full, description }: { open: boolean; onClose: () => void; title: string; children: ReactNode; full?: boolean; description?: string }) {
  return (
    <Drawer.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Drawer.Portal>
        <Drawer.Backdrop className="backdrop" />
        <Drawer.Viewport className="viewport">
          <Drawer.Popup className={"sheet" + (full ? " full" : "")}>
            <div className="handle" aria-hidden="true" />
            <Drawer.Title render={<span />} className="sr-title" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
              {title}
            </Drawer.Title>
            {description ? <Drawer.Description style={{ display: "none" }}>{description}</Drawer.Description> : null}
            <Drawer.Content>{children}</Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/* ---------- stick figure (shared rig). Animation writes the SVG directly, never through React state ---------- */
const reduce = typeof matchMedia !== "undefined" ? matchMedia("(prefers-reduced-motion: reduce)") : ({ matches: false } as any);
export function Figure({ k, animate = false, speed = 1, playing = true, onPhase, fit = "icon" }: { k: string; animate?: boolean; speed?: number; playing?: boolean; onPhase?: (t: number) => void; fit?: "icon" | "stage" }) {
  const g = useRef<SVGGElement>(null);
  const pose = RIG.POSES[k];
  const vb = pose ? (fit === "stage" ? "0 0 200 200" : iconVB(k, animate)) : "0 0 24 24";
  useEffect(() => {
    if (!pose || !g.current) return;
    const draw = (t: number) => {
      if (!g.current) return;
      let s = RIG.renderFigure(pose, t);
      if (fit === "icon") s = s.replace(GR_RE, "");
      g.current!.innerHTML = s;
    };
    draw(animate && !reduce.matches ? 0 : 1);
    if (!animate || reduce.matches) return;
    let raf = 0, last = performance.now(), clock = 0;
    const tick = (now: number) => {
      const dt = (now - last) / 1000; last = now;
      if (playing && !document.hidden) { clock += dt * speed; draw(poseAt(pose, clock)); onPhase?.(clock); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [k, animate, speed, playing, fit]);
  if (!pose)
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12" fill="none" stroke="var(--muted)" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  return (
    <svg className="fig" viewBox={vb} aria-hidden="true">
      <g ref={g} />
    </svg>
  );
}

/* ---------- device helpers ---------- */
export function haptic(pattern: number | number[]) {
  if (!useApp.getState().prefs.haptics) return;
  try { navigator.vibrate?.(pattern); } catch {}
}

export function useWakeLock(active: boolean) {
  const enabled = useApp((s) => s.prefs.wake);
  useEffect(() => {
    if (!active || !enabled || !("wakeLock" in navigator)) return;
    let lock: any = null, gone = false;
    const req = async () => { try { lock = await (navigator as any).wakeLock.request("screen"); } catch {} };
    const vis = () => { if (!document.hidden && !gone) req(); };
    req();
    document.addEventListener("visibilitychange", vis);
    return () => { gone = true; document.removeEventListener("visibilitychange", vis); try { lock?.release(); } catch {} };
  }, [active, enabled]);
}
