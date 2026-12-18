import { spawn } from "node:child_process";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const {version} = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
const args = process.argv.slice(2);
const parallel = args.includes("--parallel");
const requested = args.filter(arg => arg !== "--parallel");
const desktop = process.platform === "win32" ? "windows" : process.platform === "linux" ? "linux" : undefined;
const targets = [...new Set(requested.length ? requested : [desktop, "android"].filter(Boolean))];

if (targets.some(target => target !== "android" && target !== desktop)) {
  throw Error("Доступные цели: " + [desktop, "android"].filter(Boolean).join(", "));
}

function run(script, args, frontendDist) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: root, stdio: "inherit", env: { ...process.env, SNAPI_FRONTEND_DIST: frontendDist },
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(Error(script + " завершился с кодом " + (code ?? signal)));
    });
  });
}

async function build(target) {
  const dist = "node_modules/.cache/snapi-build/" + target;
  if (target === "android") {
    await run("scripts/build-android.mjs", [], dist);
    await copyFile(resolve(root, "artifacts/android/Snapi-arm64-debug.apk"),
      resolve(root, "artifacts/android/Snapi-" + version + "-Android-ARM64.apk"));
    return;
  }
  const windows = target === "windows";
  await run(windows ? "server/stage-bundle.mjs" : "scripts/stage-linux.mjs", [], dist);
  await run("node_modules/@tauri-apps/cli/tauri.js", [
    "build", "--bundles", windows ? "nsis" : "deb",
    "--config", JSON.stringify({ build: { frontendDist: "../" + dist } }),
  ], dist);
  if (windows) {
    await mkdir(resolve(root, "artifacts"), { recursive: true });
    await copyFile(resolve(root, "src-tauri/target/release/bundle/nsis/Snapi_" + version + "_x64-setup.exe"),
      resolve(root, "artifacts/Snapi-" + version + "-Windows-x64-Setup.exe"));
  }
}

if (parallel) {
  const results = await Promise.allSettled(targets.map(build));
  const failures = results.filter(result => result.status === "rejected");
  if (failures.length) throw new AggregateError(failures.map(result => result.reason), "Сборка устройств завершилась с ошибками");
} else {
  for (const target of targets) await build(target);
}
