export default async function render(root: HTMLElement, chat: { label: string }, ui: any) {
  const key = "dictionary";
  const fields = ["Слово", "Перевод", "Пример"].map(label => ui.input(label, label));
  const search = ui.input("Поиск", "Найти слово");
  const table = document.createElement("table");
  table.style.cssText = "width:100%;text-align:left;border-spacing:12px";
  const header = table.createTHead().insertRow();
  for (const title of ["Слово", "Перевод", "Пример"]) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = title;
    header.append(cell);
  }
  const body = table.createTBody();
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  let rows: string[][] = [];
  function refresh() {
    const query = search.value.trim().toLocaleLowerCase();
    body.replaceChildren();
    for (const row of rows) {
      if (!row.some(value => value.toLocaleLowerCase().includes(query))) continue;
      const line = body.insertRow();
      for (const value of row) line.insertCell().textContent = value;
    }
  }
  function receive(value: unknown) {
    rows = Array.isArray(value) ? value.filter(row =>
      Array.isArray(row) && row.length === 3 && row.every(cell => typeof cell === "string")) : [];
    refresh();
  }
  const add = ui.button("Добавить слово", async () => {
    const row = fields.map((field: HTMLInputElement) => field.value.trim());
    if (!row[0] || !row[1] || add.disabled) return;
    add.disabled = true;
    try {
      const next = [row, ...rows];
      await ui.storage.set(key, next);
      receive(next);
      for (const field of fields) field.value = "";
      status.textContent = "Сохранено";
    } catch {
      status.textContent = "Не удалось сохранить. Попробуйте ещё раз.";
    } finally {
      add.disabled = false;
    }
  });
  add.disabled = true;
  search.addEventListener("input", refresh);
  root.style.padding = "24px";
  root.append(ui.card(chat.label, ui.stack(search, table, ...fields, add, status)));
  ui.storage.subscribe(key, receive);
  receive(await ui.storage.get(key));
  add.disabled = false;
}
