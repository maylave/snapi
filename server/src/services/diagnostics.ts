type Entry = { at: string; event: string; detail: string };

const entries: Entry[] = [];

export function logDiagnostic(event: string, detail = "") {
  entries.push({ at: new Date().toISOString(), event, detail });
  if (entries.length > 150) entries.shift();
}

export function getDiagnostics() {
  return entries.slice();
}
