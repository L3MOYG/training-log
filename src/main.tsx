import { createRoot } from "react-dom/client";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./styles.css";
import { App } from "./App";
import { init, type Bundle } from "./lib/store";

async function boot() {
  // The preview build (Claude artifact) may ship a seed with the current data; the PWA starts empty or from GitHub.
  let seed: Bundle | null = null;
  if (__PREVIEW__) {
    try {
      const el = document.getElementById("seed");
      if (el?.textContent) seed = JSON.parse(el.textContent);
    } catch {}
  }
  await init(seed);
  createRoot(document.getElementById("root")!).render(<App />);
}
boot();
