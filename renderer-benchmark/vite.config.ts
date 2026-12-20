import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root: projectRoot,
  publicDir: resolve(projectRoot, "../assets"),
  build: {
    rollupOptions: {
      input: {
        benchmark: resolve(projectRoot, "index.html"),
        assetViewer: resolve(projectRoot, "asset-viewer.html"),
      },
    },
  },
});
