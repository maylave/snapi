import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { pipeline } from "node:stream/promises";

const apk = new URL("../artifacts/android/Snapi-arm64-debug.apk", import.meta.url);
const port = 4174;
await stat(apk);

const server = createServer(async (request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  if (request.url === "/") {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    response.end('<!doctype html><html lang="ru"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Обновление Snapi</title><main style="max-width:32rem;margin:3rem auto;padding:1rem;font:1.15rem system-ui"><h1>Обновление Snapi</h1><p><a href="/Snapi-arm64-debug.apk">Скачать APK для Android ARM64</a></p><p>Откройте загруженный APK и подтвердите обновление в Android.</p></main></html>');
    return;
  }
  if (request.url !== "/Snapi-arm64-debug.apk") {
    response.writeHead(404).end();
    return;
  }
  try {
    const { size } = await stat(apk);
    response.writeHead(200, {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Disposition": 'attachment; filename="Snapi-arm64-debug.apk"',
      "Content-Length": size,
      "Cache-Control": "no-store",
    });
    if (request.method === "HEAD") response.end();
    else await pipeline(createReadStream(apk), response);
  } catch (error) {
    if (!response.headersSent && !response.destroyed) response.writeHead(503).end();
    if (!request.destroyed) console.error(error);
  }
});

server.listen(port, "0.0.0.0", () => {
  for (const entry of Object.values(networkInterfaces()).flat()) {
    if (entry?.family === "IPv4" && !entry.internal) console.log("Snapi Android update:", "http://" + entry.address + ":" + port);
  }
});
