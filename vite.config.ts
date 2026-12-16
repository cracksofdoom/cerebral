/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";

// pdf.js fetches these at runtime: wasm image decoders (JBIG2 is common in scanned books, plus
// JPEG 2000), character maps for CJK text, ICC profiles, and the 14 standard PDF fonts.
// Served from /pdfjs/<folder>/ and passed to <Document options> in PdfReader.
const PDFJS_ASSETS = ["cmaps", "standard_fonts", "wasm", "iccs"];

// Set by `tauri android dev` / `tauri ios dev` so a physical device can reach the dev server.
const host = process.env.TAURI_DEV_HOST;

// https://v2.tauri.app/start/frontend/vite/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    viteStaticCopy({
      targets: PDFJS_ASSETS.map((folder) => ({
        src: `node_modules/pdfjs-dist/${folder}/*`,
        dest: `pdfjs/${folder}`,
        rename: { stripBase: true },
      })),
    }),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  // Keep Rust errors visible in the terminal.
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  build: {
    // Tauri uses Chromium on Windows/Android and WebKit on macOS/iOS/Linux.
    target: process.env.TAURI_ENV_PLATFORM === "windows" ? "chrome111" : "safari16",
    minify: process.env.TAURI_ENV_DEBUG ? false : "oxc",
    sourcemap: Boolean(process.env.TAURI_ENV_DEBUG),
    // Assets load from local disk, not the network. The reader (pdf.js, epub.js) and the
    // editor (BlockNote) are already lazy routes, so large chunks cost little here.
    chunkSizeWarningLimit: 1500,
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
  },
});
