// Custom colours from any RGB value. The accent and the signal colour are fitted per theme so text on the
// background keeps 4.5:1 contrast; the neutral tint derives every grey from one hue at low saturation.
import type { Prefs } from "./store";

export type RGB = [number, number, number];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export function parseColor(s: string): RGB | null {
  s = String(s || "").trim();
  let m = s.match(/^#?([0-9a-f]{3})$/i);
  if (m) return m[1].split("").map((c) => parseInt(c + c, 16)) as RGB;
  m = s.match(/^#?([0-9a-f]{6})$/i);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16)) as RGB;
  m = s.match(/^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})/i) || s.match(/^(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})$/);
  if (m) { const v = [m[1], m[2], m[3]].map(Number); return v.every((x) => x >= 0 && x <= 255) ? (v as RGB) : null; }
  return null;
}
export const toHex = ([r, g, b]: RGB) => "#" + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("").toUpperCase();

function lin(c: number) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
export const luminance = ([r, g, b]: RGB) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function contrast(a: RGB, b: RGB) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

export function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
export function hslToRgb(h: number, s: number, l: number): RGB {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255].map(Math.round) as RGB;
}
export const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as RGB;

export const BASE = { dark: { bg: parseColor("#0D0D13")!, surface: parseColor("#16161F")! }, light: { bg: parseColor("#F5F5F9")!, surface: parseColor("#FFFFFF")! } };

// Move lightness away from the background until the colour reads as text on it (4.5:1) and on the cards.
export function fitTo(c: RGB, bg: RGB, dark: boolean, target = 4.5): RGB {
  let [h, s, l] = rgbToHsl(c), out = c;
  for (let i = 0; i < 60 && contrast(out, bg) < target; i++) { l = clamp(l + (dark ? 0.015 : -0.015)); out = hslToRgb(h, s, l); }
  return out;
}

export function neutrals(tint: RGB | null, dark: boolean) {
  const [h, s0] = tint ? rgbToHsl(tint) : [240, 0.12];
  const s = Math.min(s0, 0.35);
  const L = dark
    ? { bg: 0.064, surface: 0.104, s2: 0.14, s3: 0.175, line: 0.18, ink: 0.935, muted: 0.66, faint: 0.47 }
    : { bg: 0.966, surface: 1, s2: 0.94, s3: 0.905, line: 0.9, ink: 0.1, muted: 0.42, faint: 0.6 };
  const c = (l: number, k: number) => hslToRgb(h, s * k, l);
  return { bg: c(L.bg, 1), surface: c(L.surface, 1), s2: c(L.s2, 0.9), s3: c(L.s3, 0.9), line: c(L.line, 0.8), ink: c(L.ink, 0.3), muted: c(L.muted, 0.35), faint: c(L.faint, 0.35) };
}

const VARS = ["--bg", "--surface", "--surface-2", "--surface-3", "--line", "--ink", "--muted", "--faint", "--glass", "--accent", "--accent-soft", "--on-accent", "--signal", "--signal-soft"];

export function applyColors(p: Prefs, dark: boolean) {
  const st = document.documentElement.style;
  VARS.forEach((v) => st.removeProperty(v));
  const c = p.colors;
  const tint = c?.tint ? parseColor(c.tint) : null;
  let bg = dark ? BASE.dark.bg : BASE.light.bg;
  if (tint) {
    const n = neutrals(tint, dark);
    bg = n.bg;
    st.setProperty("--bg", toHex(n.bg)); st.setProperty("--surface", toHex(n.surface)); st.setProperty("--surface-2", toHex(n.s2));
    st.setProperty("--surface-3", toHex(n.s3)); st.setProperty("--line", toHex(n.line)); st.setProperty("--ink", toHex(n.ink));
    st.setProperty("--muted", toHex(n.muted)); st.setProperty("--faint", toHex(n.faint));
    st.setProperty("--glass", `rgba(${n.bg.join(",")}, ${dark ? 0.74 : 0.8})`);
  }
  if (p.accent === "custom" && c) {
    const a0 = parseColor(c.accent), s0 = parseColor(c.signal);
    if (a0) {
      const a = c.fit ? fitTo(a0, bg, dark) : a0;
      st.setProperty("--accent", toHex(a));
      st.setProperty("--accent-soft", toHex(mix(bg, a, dark ? 0.16 : 0.12)));
      const onDark = parseColor("#0D0D13")!, onLight = parseColor("#FFFFFF")!;
      st.setProperty("--on-accent", contrast(a, onLight) >= contrast(a, onDark) ? "#FFFFFF" : "#0D0D13");
    }
    if (s0) {
      const sg = c.fit ? fitTo(s0, bg, dark) : s0;
      st.setProperty("--signal", toHex(sg));
      st.setProperty("--signal-soft", toHex(mix(bg, sg, dark ? 0.14 : 0.1)));
    }
  }
}

// What the colour becomes in each theme, with its contrast on that theme's background (for the picker preview).
export function preview(hex: string, fit: boolean, tint: string | null) {
  const c = parseColor(hex);
  if (!c) return null;
  const t = tint ? parseColor(tint) : null;
  const out = (dark: boolean) => {
    const bg = t ? neutrals(t, dark).bg : dark ? BASE.dark.bg : BASE.light.bg;
    const v = fit ? fitTo(c, bg, dark) : c;
    return { hex: toHex(v), ratio: Math.round(contrast(v, bg) * 10) / 10, bg: toHex(bg) };
  };
  return { dark: out(true), light: out(false) };
}
