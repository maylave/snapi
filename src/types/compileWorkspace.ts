import kitStyle from "../../packages/plugin-sdk/ui.css?raw";
import ts from "typescript";

export function compileWorkspace(source: string, label: string, theme?: { background: string; foreground: string; accent: string }, settings: Record<string,unknown> = {}): string {
  const result = ts.transpileModule(source, {
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const error = result.diagnostics?.find(d => d.category === ts.DiagnosticCategory.Error);
  if (error) throw Error(ts.flattenDiagnosticMessageText(error.messageText, "\n"));
  const color = (value: string | undefined, fallback: string) => {
    const candidate = value?.trim();
    return candidate && /^[a-z0-9#.,%() /-]+$/i.test(candidate) ? candidate : fallback;
  };
  const tokens = [
    "--color-background:" + color(theme?.background, "#171c28"),
    "--color-on-surface:" + color(theme?.foreground, "#e7ecf5"),
    "--color-accent:" + color(theme?.accent, "#4ea8ff"),
  ].join(";");
  const nonce = crypto.randomUUID();
  const script = `const exports = {};
const pending = new Map();
let requestSequence = 0;
const subscribers = new Map();
addEventListener("message", event => {
  if (event.source !== parent) return;
  const message = event.data;
  if (message?.type === "snapi-storage-change") {
    for (const callback of subscribers.get(message.key) ?? []) callback(message.value);
  }
  if (!["snapi-storage-result", "snapi-notification-result", "snapi-navigation-result"].includes(message?.type)) return;
  const request = pending.get(message.id);
  if (!request) return;
  pending.delete(message.id);
  clearTimeout(request.timeout);
  if (message.error) request.reject(new Error(message.error));
  else request.resolve(message.value);
});
function storageRequest(action, key, value, type = "snapi-storage") {
  return new Promise((resolve, reject) => {
    const id = String(++requestSequence);
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(new Error("Snapi не ответил на запрос пакета."));
    }, 20000);
    pending.set(id, { resolve, reject, timeout });
    parent.postMessage({type, id, action, key, value}, "*");
  });
}
const ui = {
  settings: Object.freeze(${JSON.stringify(settings)}),
  navigation: {
    search: term => storageRequest("search", undefined, term, "snapi-navigation"),
    attachments: kind => storageRequest("attachments", undefined, kind, "snapi-navigation"),
  },
  notifications: {
    send: (channel, payload) => storageRequest("send", channel, payload, "snapi-notification"),
  },
  storage: {
    get: key => storageRequest("get", key),
    set: (key, value) => storageRequest("set", key, value),
    subscribe(key, callback) {
      const listeners = subscribers.get(key) ?? new Set();
      listeners.add(callback);
      subscribers.set(key, listeners);
      return () => listeners.delete(callback);
    },
  },
  button(label, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "snapi-button";
    button.textContent = label;
    if (onClick) button.addEventListener("click", onClick);
    return button;
  },
  input(label, placeholder = "") {
    const input = document.createElement("input");
    input.className = "snapi-input";
    input.setAttribute("aria-label", label);
    input.placeholder = placeholder;
    return input;
  },
  card(title, ...children) {
    const card = document.createElement("section");
    card.className = "snapi-card";
    const heading = document.createElement("h2");
    heading.textContent = title;
    card.append(heading, ...children);
    return card;
  },
  toolbar(...children) {
    const bar=document.createElement("div");
    bar.className="snapi-toolbar";bar.append(...children);return bar;
  },
  badge(text) {
    const badge=document.createElement("span");
    badge.className="snapi-badge";badge.textContent=text;return badge;
  },
  stack(...children) {
    const stack = document.createElement("div");
    stack.className = "snapi-stack";
    stack.append(...children);
    return stack;
  },
};
try {
${result.outputText}
if (typeof exports.default !== "function") throw Error("Экспортируйте функцию через export default");
await exports.default(document.getElementById("app"), ${JSON.stringify({label})}, ui);
} catch (e) {
 document.body.textContent = "Ошибка интерфейса: " + e.message;
 parent.postMessage({workspaceError:String(e.message)}, "*");
}`;
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'"><style>:root{${tokens}}html,body,#app{height:100%;margin:0}body{font:16px system-ui;color:var(--color-on-surface);background:var(--color-background);color-scheme:dark}
.snapi-stack{display:grid;gap:12px}
.snapi-card{padding:20px;border-radius:16px;border:1px solid color-mix(in srgb,var(--color-on-surface) 16%,transparent);background:color-mix(in srgb,var(--color-background) 94%,var(--color-on-surface))}
.snapi-card h2{margin:0 0 16px;font-size:1.2rem}
.snapi-input,.snapi-button{box-sizing:border-box;padding:.65rem .9rem;border-radius:10px;font:inherit}
.snapi-input{min-width:0;background:var(--color-background);color:inherit;border:1px solid color-mix(in srgb,var(--color-on-surface) 35%,transparent)}
.snapi-button{border:0;background:var(--color-accent);color:var(--color-background);cursor:pointer;font-weight:600}
.snapi-button:focus-visible,.snapi-input:focus-visible{outline:2px solid var(--color-on-surface);outline-offset:2px}
${kitStyle}</style><main id="app"></main><script type="module" nonce="${nonce}">${script.replace(/<\/script/gi, "<\\/script")}<\/script>`;
}
