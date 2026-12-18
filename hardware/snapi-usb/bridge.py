import json
import re
import threading
import time
import webbrowser
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote
from uuid import uuid4

import serial
from serial.tools import list_ports

HOST = "127.0.0.1"
PORT = 8765
ADDRESS = f"http://{HOST}:{PORT}"
CAPACITY = 256 * 1024
ID = re.compile(r"[0-9a-f]{24}")
PAGE = Path(__file__).with_name("index.html")
ERRORS = {
    "ERR full": "Память платы заполнена.",
    "ERR write": "Не удалось записать файл. Проверьте свободное место на плате.",
    "ERR storage": "Память платы недоступна.",
    "ERR missing": "Файл на плате не найден.",
}


class Board:
    def __init__(self):
        self.lock = threading.Lock()
        self.connection = None

    def close(self):
        if self.connection:
            self.connection.close()
        self.connection = None

    def line(self, command):
        self.connection.write((command + "\n").encode())
        reply = self.connection.readline(256).decode("ascii", errors="replace").strip()
        if not reply:
            raise TimeoutError("Плата не ответила.")
        if reply.startswith("ERR"):
            raise ValueError(ERRORS.get(reply, "Плата отклонила запрос."))
        return reply

    def read(self, command):
        match = re.fullmatch(r"OK (\d+)", self.line(command))
        if not match:
            raise OSError("Неизвестный ответ платы.")
        size = int(match[1])
        if size > CAPACITY + 2048:
            raise OSError("Плата прислала слишком большой ответ.")
        data = self.connection.read(size)
        if len(data) != size:
            raise OSError("Ответ платы получен не полностью.")
        return data

    def list(self):
        ids = self.read("LIST").decode().splitlines()
        items = []
        for id in ids:
            if ID.fullmatch(id):
                metadata = json.loads(self.read("META " + id))
                items.append({**metadata, "id": id})
        return sorted(items, key=lambda item: item["at"], reverse=True)

    def put(self, name, kind, data):
        id = uuid4().hex[:24]
        metadata = {"name": name, "kind": kind, "size": len(data), "at": datetime.now().astimezone().isoformat()}
        record = json.dumps(metadata, ensure_ascii=False).encode() + b"\n" + data
        if self.line(f"PUT {id} {len(record)}") != "READY":
            raise OSError("Плата не готова принять данные.")
        self.connection.write(record)
        if self.connection.readline(128).strip() != b"OK":
            raise ValueError("Не удалось сохранить данные. Возможно, память платы заполнена.")

    def watch(self):
        while True:
            try:
                ports = [p.device for p in list_ports.comports() if (p.vid, p.pid) == (0x303A, 0x1001)]
                open_browser = False
                with self.lock:
                    if self.connection and self.connection.port not in ports:
                        self.close()
                    if not self.connection:
                        for port in ports:
                            try:
                                self.connection = serial.Serial(port, 115200, timeout=1.5, write_timeout=4)
                                self.connection.reset_input_buffer()
                                if self.line("HELLO") == "SNAPI-USB 1":
                                    open_browser = True
                                    break
                            except (OSError, ValueError, serial.SerialException):
                                pass
                            self.close()
                if open_browser:
                    webbrowser.open(ADDRESS)
            except OSError:
                pass
            time.sleep(2)


board = Board()


class Handler(BaseHTTPRequestHandler):
    def send(self, status, data, mime="application/json; charset=utf-8", extra=None):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        for key, value in (extra or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(data)

    def json(self, status, payload):
        self.send(status, json.dumps(payload, ensure_ascii=False).encode())

    def board_call(self, action):
        with board.lock:
            if not board.connection:
                raise ValueError("Подключите ESP32 по USB.")
            try:
                return action()
            except (OSError, serial.SerialException):
                board.close()
                raise ValueError("Связь с платой прервалась. Попробуйте ещё раз.")

    def do_GET(self):
        if self.headers.get("Host") != f"{HOST}:{PORT}":
            self.send_error(403)
            return
        try:
            if self.path == "/":
                self.send(200, PAGE.read_bytes(), "text/html; charset=utf-8")
            elif self.path == "/api/items":
                self.json(200, self.board_call(board.list))
            elif self.path.startswith("/api/item/") and ID.fullmatch(id := self.path.removeprefix("/api/item/")):
                record = self.board_call(lambda: board.read("GET " + id))
                header, _, data = record.partition(b"\n")
                metadata = json.loads(header)
                if metadata["kind"] == "note":
                    self.send(200, data, "text/plain; charset=utf-8")
                else:
                    self.send(200, data, "application/octet-stream", {
                        "Content-Disposition": "attachment; filename*=UTF-8''" + quote(metadata["name"], safe="")
                    })
            else:
                self.send_error(404)
        except (ValueError, KeyError) as error:
            self.json(409, {"error": str(error)})

    def do_POST(self):
        if (self.path != "/api/items" or self.headers.get("Origin") != ADDRESS or
                self.headers.get("Host") != f"{HOST}:{PORT}" or self.headers.get("X-Snapi-USB") != "1"):
            self.send_error(403)
            return
        try:
            length = int(self.headers.get("Content-Length", "-1"))
            name = unquote(self.headers.get("X-Name", "")).strip()[:180]
            kind = self.headers.get("X-Kind")
            if not (0 < length <= CAPACITY and name and kind in ("file", "note")):
                raise ValueError("Укажите название и выберите файл до 256 КиБ.")
            data = self.rfile.read(length)
            if len(data) != length:
                raise ValueError("Данные получены не полностью.")
            self.board_call(lambda: board.put(name, kind, data))
            self.json(201, {"ok": True})
        except (ValueError, KeyError) as error:
            self.json(409, {"error": str(error)})


if __name__ == "__main__":
    with ThreadingHTTPServer((HOST, PORT), Handler) as server:
        threading.Thread(target=board.watch, daemon=True).start()
        print(f"Snapi USB: {ADDRESS}. Для выхода нажмите Ctrl+C.")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
