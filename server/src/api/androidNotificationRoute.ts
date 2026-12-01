import type { HttpRoute } from "./wsServer.js";

const pending: { title: string; body: string }[] = [];

export function queueAndroidNotification(title: string, body: string) {
  pending.push({ title, body });
  if (pending.length > 50) pending.shift();
}

export const androidNotificationRoute: HttpRoute = async (request, response, url) => {
  if (url.pathname !== "/android/notifications") return false;
  const token = process.env.SNAPI_ANDROID_NOTIFICATION_TOKEN;
  if (!token || request.method !== "GET" || request.headers.authorization !== "Bearer " + token) {
    response.writeHead(404).end();
    return true;
  }
  response.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(pending.splice(0)));
  return true;
};
