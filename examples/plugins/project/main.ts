type SourceFile = { path: string; text: string | null };
type Snapshot = { name: string; files: SourceFile[]; skipped: number };
export default async function render(root, chat, ui) {
  const picker = document.createElement("input");
  picker.type = "file";
  picker.setAttribute("webkitdirectory", "");
  picker.hidden = true;
  const search = ui.input("Поиск файла", "Введите имя или часть пути");
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  const list = document.createElement("select");
  list.size = 10;
  list.setAttribute("aria-label", "Файлы проекта");
  const preview = document.createElement("pre");
  preview.style.cssText = "overflow:auto;max-height:55vh;padding:12px;tab-size:2";
  let snapshot: Snapshot | undefined;
  function selectFile() {
    const file = snapshot?.files.find(item => item.path === list.value);
    preview.textContent = file ? file.text ?? "Двоичный файл. Сохранено только имя." : "";
  }
  function filter() {
    const needle = search.value.trim().toLowerCase();
    const options = (snapshot?.files ?? []).filter(f => f.path.toLowerCase().includes(needle))
      .map(f => new Option(f.path, f.path));
    list.replaceChildren(...options);
    list.selectedIndex = options.length ? 0 : -1;
    selectFile();
  }
  function receive(value) {
    snapshot = value;
    status.textContent = snapshot ? snapshot.name + " · файлов: " + snapshot.files.length + " · исключено: " + snapshot.skipped : "Выберите папку с исходниками.";
    filter();
  }
  const upload = ui.button("Загрузить папку", () => picker.click());
  picker.onchange = async () => {
    const selection = Array.from(picker.files ?? []);
    picker.value = "";
    if (!selection.length) return;
    const name = selection[0].webkitRelativePath.split("/")[0];
    if (snapshot && !replace.checked) {status.textContent="Для обновления разрешите замену снимка и выберите папку ещё раз."; return;}
    upload.disabled = true;
    try {
      const files: SourceFile[] = [];
      let bytes = 0, skipped = 0;
      const decoder = new TextDecoder("utf-8", {fatal:true});
      for (const file of selection) {
        const parts = file.webkitRelativePath.split("/").slice(1);
        if (parts.some(p => [".git","node_modules","dist","target",".env"].includes(p) || p.startsWith(".env."))) { skipped++; continue; }
        if (files.length >= 2000 || file.size > 2*1024*1024 - bytes) throw Error("Выберите меньшую папку: до 2 МБ и 2000 файлов.");
        bytes += file.size;
        const raw = new Uint8Array(await file.arrayBuffer());
        let text: string | null = null;
        if (!raw.includes(0)) { try { text = decoder.decode(raw); } catch { /* Binary or non-UTF-8. */ } }
        files.push({path:parts.join("/"),text});
      }
      files.sort((a,b)=>a.path.localeCompare(b.path));
      if (!files.length) throw Error("В папке нет подходящих файлов.");
      const next = {name, files, skipped};
      await ui.storage.set("snapshot",next);
      replace.checked=false;
      receive(next);
    } catch(e) { status.textContent = String(e); }
    finally { upload.disabled = false; }
  };
  const replace = document.createElement("input"); replace.type="checkbox";
  const consent = document.createElement("label"); consent.append(replace," Разрешить замену сохранённого снимка");
  search.oninput = filter; list.onchange = selectFile;
  receive(await ui.storage.get("snapshot"));
  ui.storage.subscribe("snapshot", receive);
  root.append(ui.card(chat.label, ui.stack(upload, picker, consent, status, search, list, preview)));
}