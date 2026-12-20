import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));
const apiTarget = process.env.ISLAND_API_PROXY_TARGET ?? "http://localhost:3000";

export default defineConfig({
  root: projectRoot,
  plugins: [react()],
  publicDir: resolve(projectRoot, "../../assets"),
  preview: {
    proxy: {
      "/api": { target: apiTarget, ws: true },
    },
  },
  resolve: {
    dedupe: ["@babylonjs/core"],
  },
  optimizeDeps: {
    include: [
      "@babylonjs/core/Loading/sceneLoader.js",
      "@babylonjs/loaders/glTF",
    ],
  },
  server: {
    proxy: {
      "/api": { target: apiTarget, ws: true },
    },
  },
});
