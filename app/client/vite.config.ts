import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here("."),
  plugins: [react()],
  clearScreen: false,
  server: { port: 1430, strictPort: true },
  // three.js alone is larger than the default warning limit.
  build: { target: "safari16", outDir: "../../dist", emptyOutDir: true, chunkSizeWarningLimit: 1500 },
});
