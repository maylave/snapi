import {readFile} from "node:fs/promises";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
// @ts-expect-error type error without @types/node package
import process from "node:process";
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [vue(), tailwindcss(), {
    name: "snapi-local-api",
    configureServer(server) {
      server.middlewares.use("/__snapi/port", async (_request, response) => {
        try {
          const {port} = JSON.parse(await readFile(new URL("./server/.port.json", import.meta.url), "utf8"));
          response.setHeader("Content-Type", "application/json");
          response.end(JSON.stringify({port}));
        } catch { response.statusCode = 503; response.end(); }
      });
    },
  }],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: { outDir: process.env.SNAPI_FRONTEND_DIST || "dist" },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
}));
