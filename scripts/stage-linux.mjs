import { copyFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "../server/node_modules/esbuild/lib/main.js";

if (process.platform !== "linux" || process.arch !== "x64" || Number(process.versions.node.split(".")[0]) !== 24) {
  throw new Error("Snapi Linux packages require Linux x64 and Node.js 24.");
}
const root = resolve(import.meta.dirname, "..");
const bin = resolve(root, "src-tauri/binaries");
await mkdir(bin, { recursive: true });
await copyFile(process.execPath, resolve(bin, "snapi-node-x86_64-unknown-linux-gnu"));
await build({
  absWorkingDir: root,
  entryPoints: ["server/src/index.ts"],
  bundle: true,
  platform: "node",
  target: "node24",
  format: "cjs",
  alias: {
    "better-sqlite3": "./server/src/db/android-sqlite.ts",
    "drizzle-orm/better-sqlite3": "./server/node_modules/drizzle-orm/node-sqlite/index.js",
  },
  outfile: resolve(bin, "snapi-linux-server.cjs"),
});
