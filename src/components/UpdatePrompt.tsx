import { useEffect } from "react";
import { toast } from "sonner";

// "Update ready" prompt: the new version installs in the background and applies when the user taps Actualizar.
export function UpdatePrompt() {
  useEffect(() => {
    if (__PREVIEW__ || !("serviceWorker" in navigator)) return;
    let cancelled = false;
    import("virtual:pwa-register").then(({ registerSW }) => {
      if (cancelled) return;
      const update = registerSW({
        onNeedRefresh() {
          toast("Actualización lista", {
            description: "Una nueva versión del Training Log está instalada.",
            duration: Infinity,
            action: { label: "Actualizar", onClick: () => update(true) },
          });
        },
        onOfflineReady() {
          toast("Lista para usarse sin conexión");
        },
        onRegisteredSW(_url, reg) {
          if (reg) setInterval(() => reg.update(), 60 * 60 * 1000);
        },
      });
    });
    return () => { cancelled = true; };
  }, []);
  return null;
}
