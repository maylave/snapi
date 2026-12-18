import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { build } from "../server/node_modules/esbuild/lib/main.js";

const root = resolve(import.meta.dirname, "..");
const toolchain = join(root, ".git", "android-sdk-download");
function firstDirectory(parent) {
  return readdirSync(parent, { withFileTypes: true, throwIfNoEntry: false })
    ?.find(entry => entry.isDirectory())?.name;
}
const androidHome = process.env.ANDROID_HOME ?? join(toolchain, "sdk");
const ndkHome = process.env.NDK_HOME ?? join(androidHome, "ndk", "28.2.13676358");
const jdk = firstDirectory(join(toolchain, "java"));
const javaHome = process.env.JAVA_HOME ?? (jdk && join(toolchain, "java", jdk));
const nativeTools = join(ndkHome, "toolchains", "llvm", "prebuilt");
const nativeHost = firstDirectory(nativeTools);
if (!javaHome || !nativeHost) throw Error("Для сборки нужны JAVA_HOME, ANDROID_HOME и NDK_HOME.");

const android = join(root, "src-tauri", "gen", "android");
const main = join(android, "app", "src", "main");
if (!existsSync(join(android, "gradlew.bat"))) throw Error("Сначала выполни tauri android init.");
const nodeLibrary = process.env.SNAPI_ANDROID_LIBNODE ?? join(toolchain, "bin", "arm64-v8a", "libnode.so");
if (!existsSync(nodeLibrary)) throw Error("Укажи путь к ARM64 libnode.so в SNAPI_ANDROID_LIBNODE.");

const host = join(nativeTools, nativeHost);
const compiler = join(host, "bin", process.platform === "win32" ? "clang++.exe" : "clang++");
const libraries = join(main, "jniLibs", "arm64-v8a");
mkdirSync(libraries, { recursive: true });
copyFileSync(nodeLibrary, join(libraries, "libnode.so"));
copyFileSync(join(host, "sysroot", "usr", "lib", "aarch64-linux-android", "libc++_shared.so"), join(libraries, "libc++_shared.so"));

function run(executable, args, env = process.env) {
  const result = spawnSync(executable, args, { cwd: root, stdio: "inherit", env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(compiler, [
  "--target=aarch64-linux-android24", "-shared", "-fPIC",
  "-Wl,-z,max-page-size=16384", join(main, "cpp", "snapi_backend.cpp"),
  "-L" + libraries, "-lnode", "-o", join(libraries, "libsnapi_backend.so"),
]);

const bundle = join(main, "assets", "snapi-server.cjs");
mkdirSync(dirname(bundle), { recursive: true });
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
  outfile: bundle,
});

const buildEnvironment = {
  ...process.env,
  JAVA_HOME: javaHome, ANDROID_HOME: androidHome, NDK_HOME: ndkHome,
  VITE_API_URL: "http://127.0.0.1:3000",
};
const tauri = spawnSync(process.execPath, [
  "node_modules/@tauri-apps/cli/tauri.js", "android", "build",
  "--debug", "--apk", "--target", "aarch64",
  ...(process.env.SNAPI_FRONTEND_DIST
    ? ["--config", JSON.stringify({ build: { frontendDist: "../" + process.env.SNAPI_FRONTEND_DIST } })]
    : []),
], { cwd: root, env: buildEnvironment, stdio: ["inherit", "inherit", "pipe"], encoding: "utf8" });
if (tauri.error) throw tauri.error;
process.stderr.write(tauri.stderr ?? "");
if (tauri.status !== 0) {
  if (process.platform !== "win32" || !tauri.stderr?.includes("Creation symbolic link is not allowed")) {
    process.exit(tauri.status ?? 1);
  }
  const tauriLibrary = join(root, "src-tauri", "target", "aarch64-linux-android", "debug", "libsnapi_app_lib.so");
  copyFileSync(tauriLibrary, join(libraries, "libsnapi_app_lib.so"));
  run(process.env.ComSpec ?? "cmd.exe", [
    "/d", "/c", "src-tauri\\gen\\android\\gradlew.bat", "-p", "src-tauri/gen/android",
    ":app:assembleArm64Debug", "-x", ":app:rustBuildArm64Debug", "--console=plain",
  ], buildEnvironment);
}

const output = join(root, "artifacts", "android");
mkdirSync(output, { recursive: true });
const apk = join(output, "Snapi-arm64-debug.apk");
copyFileSync(join(android, "app", "build", "outputs", "apk", "arm64", "debug", "app-arm64-debug.apk"), apk);
console.log("APK: " + apk);
