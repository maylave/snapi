// src/api/client.ts
import { ref } from "vue";
import type { ApiActions, ServerEvents } from "./protocol";

export type ConnectionStatus = "connecting" | "open" | "closed";

interface Pending {
  resolve: (value: any) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

class ApiClient {
  /** Для индикатора «нет связи с сервером» в UI */
  readonly status = ref<ConnectionStatus>("closed");

  private ws: WebSocket | null = null;
  private pending = new Map<string, Pending>();
  private listeners = new Map<string, Set<(data: any) => void>>();
  private openListeners = new Set<() => void>();
  private seq = 0;
  private retry = 0;
  private manualClose = false;

  constructor(private url: string) {
    // 🌟 Запускаем соединение сразу при создании клиента
    this.connect();
  }

  connect() {
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    this.manualClose = false;
    this.status.value = "connecting";

    const ws = new WebSocket(this.url);
    this.ws = ws;

    ws.onopen = () => {
      this.retry = 0;
      this.status.value = "open";
      this.openListeners.forEach((cb) => cb());
    };

    ws.onmessage = (e) => this.handleMessage(e.data);

    ws.onerror = () => {
      ws.close();
    };

    ws.onclose = () => {
      this.ws = null;
      this.status.value = "closed";
      this.rejectAll(new Error("Соединение с сервером потеряно"));

      if (!this.manualClose) {
        setTimeout(
          () => this.connect(),
          Math.min(1000 * 2 ** this.retry++, 10_000),
        );
      }
    };
  }

  disconnect() {
    this.manualClose = true;
    this.ws?.close();
  }

  /** Запрос → ответ. Ждет открытия сокета при статусе "connecting" */
  async request<A extends keyof ApiActions>(
    action: A,
    data?: ApiActions[A]["req"],
    timeoutMs = 15_000,
  ): Promise<ApiActions[A]["res"]> {
    // 1. Если сокет закрыт — запускаем подключение
    if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
      this.connect();
    }

    // 2. Если сокет еще подключается — ждем события onopen
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error("Таймаут подключения к серверу"));
        }, 5000);

        const unbind = this.onOpen(() => {
          clearTimeout(timeout);
          unbind();
          resolve();
        });
      });
    }

    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      throw new Error("Нет соединения с сервером");
    }

    const requestId = `${Date.now().toString(36)}-${++this.seq}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error(`Сервер не ответил на ${action}`));
      }, timeoutMs);

      this.pending.set(requestId, { resolve, reject, timer });
      ws.send(JSON.stringify({ requestId, action, data }));
    });
  }

  /** Подписка на событие сервера. Возвращает функцию отписки */
  on<K extends keyof ServerEvents>(
    event: K,
    cb: (data: ServerEvents[K]) => void,
  ) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(cb);
    return () => this.listeners.get(event)?.delete(cb);
  }

  /** Вызывается при каждом (пере)подключении */
  onOpen(cb: () => void) {
    this.openListeners.add(cb);
    return () => this.openListeners.delete(cb);
  }

  private handleMessage(raw: string) {
    let packet: any;
    try {
      packet = JSON.parse(raw);
    } catch {
      return;
    }

    if (packet.requestId) {
      const pending = this.pending.get(packet.requestId);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.pending.delete(packet.requestId);
      if (packet.status === "ok") pending.resolve(packet.payload);
      else pending.reject(new Error(packet.message ?? "Ошибка сервера"));
      return;
    }

    if (packet.event) {
      this.listeners.get(packet.event)?.forEach((cb) => cb(packet.data));
    }
  }

  private rejectAll(error: Error) {
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(error);
    }
    this.pending.clear();
  }
}

const API_URL: string = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:3000";
export const api = new ApiClient(API_URL.replace(/^http/, "ws"));
