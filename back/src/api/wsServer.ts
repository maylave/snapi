// src/wsServer.ts
import http from "node:http";
import { WebSocketServer, WebSocket, type RawData } from "ws";

type ApiHandler = (data: any, ws: WebSocket) => Promise<any>;

/** HTTP-маршрут: вернуть true, если запрос обработан */
export type HttpRoute = (
  req: http.IncomingMessage,
  res: http.ServerResponse,
  url: URL,
) => Promise<boolean>;

export interface WsStartOptions {
  host?: string;
  /** Разрешённые Origin для браузерных клиентов. Пустой список = без проверки */
  allowedOrigins?: string[];
}

export class WsServerManager {
  private httpServer: http.Server | null = null;
  private wss: WebSocketServer | null = null;
  private handlers = new Map<string, ApiHandler>();
  private routes: HttpRoute[] = [];
  protected clients = new Set<WebSocket>();

  start(
    port: number,
    { host = "127.0.0.1", allowedOrigins = [] }: WsStartOptions = {},
  ) {
    // Запросы без Origin — не браузерные (или <img>/<video>), их пропускаем
    const isAllowed = (origin?: string) =>
      !origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin);

    this.httpServer = http.createServer(async (req, res) => {
      const origin = req.headers.origin;
      if (!isAllowed(origin)) {
        res.writeHead(403).end();
        return;
      }
      if (origin) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type");
        res.setHeader("Vary", "Origin");
      }
      if (req.method === "OPTIONS") {
        res.writeHead(204).end();
        return;
      }

      try {
        const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
        for (const route of this.routes) {
          if (await route(req, res, url)) return;
        }
        res.writeHead(404).end();
      } catch (error) {
        console.error("[HTTP] Ошибка:", error);
        if (!res.headersSent) res.writeHead(500);
        res.end();
      }
    });

    this.wss = new WebSocketServer({
      server: this.httpServer,
      verifyClient: ({ origin }: { origin: string }) => isAllowed(origin),
    });

    this.httpServer.listen(port, host, () => {
      console.log(`[WS Server] Запущен на ws://${host}:${port}`);
    });

    this.wss.on("connection", (ws: WebSocket) => {
      this.clients.add(ws);

      ws.on("message", async (raw: RawData) => {
        let requestId: string | null = null;
        try {
          const packet = JSON.parse(raw.toString());
          requestId = packet.requestId;
          const { action, data } = packet;

          const handler = this.handlers.get(action);
          if (!handler) throw new Error(`Неизвестное действие: ${action}`);

          const result = await handler(data, ws);
          ws.send(JSON.stringify({ requestId, status: "ok", payload: result }));
        } catch (error: any) {
          console.error("[WS Server] Ошибка:", error);
          ws.send(
            JSON.stringify({
              requestId,
              status: "error",
              message: error.message,
            }),
          );
        }
      });

      ws.on("close", () => this.clients.delete(ws));
    });
  }

  register(action: string, handler: ApiHandler) {
    this.handlers.set(action, handler);
    console.log(`[WS Server] Зарегистрировано действие: ${action}`);
  }

  addRoute(route: HttpRoute) {
    this.routes.push(route);
  }

  notify(event: string, data: any) {
    const message = JSON.stringify({ event, data });
    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN) client.send(message);
    }
  }
}
