import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// PREVIEW=1 builds a single-page preview (no service worker, relative paths) for the Claude artifact.
const preview = process.env.PREVIEW === "1";
const base = preview ? "./" : process.env.BASE || "/training-log/";

export default defineConfig({
  base,
  define: { __PREVIEW__: JSON.stringify(preview), __BUILD__: JSON.stringify(new Date().toISOString().slice(0, 16)) },
  build: preview ? { assetsInlineLimit: 100_000_000, cssCodeSplit: false, modulePreload: false, rollupOptions: { output: { inlineDynamicImports: true } } } : {},
  plugins: [
    react(),
    !preview &&
      VitePWA({
        registerType: "prompt",
        includeAssets: ["icon-pixel.svg", "apple-touch-icon-pixel.png"],
        manifest: {
          name: "Training Log",
          short_name: "Training Log",
          description: "Registro de fuerza Full Body 3x con progresión automática.",
          lang: "es",
          start_url: base,
          scope: base,
          display: "standalone",
          orientation: "portrait",
          background_color: "#0D0D13",
          theme_color: "#0D0D13",
          icons: [
            { src: "icon-pixel-192.png", sizes: "192x192", type: "image/png" },
            { src: "icon-pixel-512.png", sizes: "512x512", type: "image/png" },
            { src: "icon-pixel-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
            { src: "icon-pixel-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
        },
        workbox: { globPatterns: ["**/*.{js,css,html,svg,png,woff2}"], navigateFallback: "index.html" },
      }),
  ].filter(Boolean),
  test: { environment: "node" },
});
