type SnapiUI = {
  input(label: string, placeholder?: string): HTMLInputElement;
  button(label: string, onClick?: () => void): HTMLButtonElement;
  card(title: string, ...children: Node[]): HTMLElement;
  stack(...children: Node[]): HTMLDivElement;
};

export default function render(
  root: HTMLElement,
  chat: { label: string },
  ui: SnapiUI,
) {
  const rows = [
    ["hello", "привет", "Hello, how are you?"],
    ["meeting", "встреча", "We have a meeting at 10."],
    ["draft", "черновик", "Send me the first draft."],
  ];

  const search = ui.input("Поиск", "Найти слово, перевод или пример");
  const word = ui.input("Слово", "deadline");
  const translation = ui.input("Перевод", "крайний срок");
  const example = ui.input("Пример", "The deadline is Friday.");

  const table = document.createElement("table");
  table.style.cssText = "width:100%; border-collapse:collapse; text-align:left";

  const header = table.createTHead().insertRow();
  for (const title of ["Слово", "Перевод", "Пример"]) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = title;
    cell.style.padding = "10px";
    header.append(cell);
  }

  const body = table.createTBody();

  function updateTable() {
    const query = search.value.trim().toLowerCase();
    body.replaceChildren();

    for (const row of rows) {
      if (!row.some((value) => value.toLowerCase().includes(query))) continue;

      const tr = body.insertRow();
      for (const value of row) {
        const cell = tr.insertCell();
        cell.textContent = value;
        cell.style.cssText = "padding:10px; border-top:1px solid #ffffff25";
      }
    }

    if (!body.rows.length) {
      const cell = body.insertRow().insertCell();
      cell.colSpan = 3;
      cell.textContent = "Ничего не найдено";
      cell.style.padding = "10px";
    }
  }

  function addRow() {
    if (!word.value.trim()) return word.focus();
    if (!translation.value.trim()) return translation.focus();

    rows.unshift([word.value.trim(), translation.value.trim(), example.value.trim()]);
    for (const field of [word, translation, example, search]) field.value = "";
    updateTable();
    word.focus();
  }

  search.addEventListener("input", updateTable);

  root.style.cssText = "padding:24px; box-sizing:border-box";
  root.append(
    ui.card(chat.label, ui.stack(
      search,
      table,
      word,
      translation,
      example,
      ui.button("Добавить строку", addRow),
    )),
  );

  updateTable();
}