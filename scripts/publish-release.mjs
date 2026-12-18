import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const [version, ...options] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+$/.test(version ?? "") ||
    options.some(option => !["--check", "--latest"].includes(option))) {
  throw Error("Использование: npm run release:github -- <версия> [--check] [--latest]");
}

const tag = "v" + version;
const notes = "releases/notes/" + version + ".md";
const assets = [
  "artifacts/Snapi-" + version + "-Windows-x64-Setup.exe",
  "artifacts/android/Snapi-" + version + "-Android-ARM64.apk",
];
for (const path of [notes, ...assets]) {
  const stat = statSync(resolve(root, path), { throwIfNoEntry: false });
  if (!stat?.isFile() || !stat.size) throw Error("Файл отсутствует или пуст: " + path);
}
if (!readFileSync(resolve(root, notes), "utf8").trim()) throw Error("Заметки к релизу пусты");

if (options.includes("--check")) {
  console.log([tag, notes, ...assets].join("\n"));
} else {
  const result = spawnSync("gh", [
    "release", "create", tag, ...assets, "--repo", "maylave/snapi", "--verify-tag",
    "--title", "Snapi " + version, "--notes-file", notes,
    options.includes("--latest") ? "--latest" : "--latest=false",
  ], { cwd: root, stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
