import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));
const apiTarget = process.env.ISLAND_API_PROXY_TARGET ?? "http://localhost:3000";
// Sub-path the client is served under, e.g. "/desert-island-survival/". Default "/".
const basePath = normalizeBasePath(process.env.VITE_BASE_PATH ?? "/");

function normalizeBasePath(value: string): string {
  const trimmed = value.replace(/^\/+|\/+$/g, "");
  return trimmed === "" ? "/" : `/${trimmed}/`;
}

export default defineConfig({
  root: projectRoot,
  base: basePath,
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
