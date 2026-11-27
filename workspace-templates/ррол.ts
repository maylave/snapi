type Color = { name: string; hex: string };

type PaletteUI = {
  storage: {
    get(key: string): Promise<unknown>;
    set(key: string, value: Color[]): Promise<void>;
    subscribe(key: string, callback: (value: unknown) => void): () => void;
  };
};

export default async function render(
  root: HTMLElement,
  chat: { label: string },
  ui: PaletteUI,
) {
  const key = "palette";
  let colors: Color[] = [
    { name: "Основной", hex: "#4EA8FF" },
    { name: "Фон", hex: "#171C28" },
    { name: "Текст", hex: "#E7ECF5" },
  ];

  root.innerHTML = `
    <style>
      .palette { max-width: 760px; margin: auto; padding: 24px; }
      form, article { display: flex; align-items: center; gap: 12px; }
      form { flex-wrap: wrap; margin-bottom: 20px; }
      article { padding: 10px 0; border-bottom: 1px solid currentColor; }
      .swatch { width: 32px; height: 32px; border-radius: 8px; }
      .hex { margin-left: auto; width: 9ch; font-family: monospace; }
      input, button { padding: 8px; border-radius: 8px; font: inherit; }
      button { background: var(--color-accent); color: var(--color-background); }
    </style>
    <section class="palette">
      <h1></h1>
      <form>
        <input name="color" type="color" value="#4ea8ff" aria-label="Цвет">
        <input name="name" placeholder="Название цвета" aria-label="Название цвета" required>
        <button type="submit" disabled>Добавить цвет</button>
      </form>
      <div class="colors"></div>
      <p role="status"></p>
    </section>
  `;

  root.querySelector("h1")!.textContent = chat.label;
  const form = root.querySelector("form")!;
  const button = form.querySelector("button")!;
  const list = root.querySelector(".colors")!;
  const status = root.querySelector("[role=status]")!;

  function showColors() {
    list.replaceChildren();
    for (const { name, hex } of colors) {
      const row = document.createElement("article");
      const swatch = document.createElement("span");
      swatch.className = "swatch";
      swatch.style.backgroundColor = hex;

      const label = document.createElement("span");
      label.textContent = name;

      const code = document.createElement("input");
      code.className = "hex";
      code.value = hex;
      code.readOnly = true;
      code.setAttribute("aria-label", `HEX — ${name}`);
      code.addEventListener("click", () => code.select());

      row.append(swatch, label, code);
      list.append(row);
    }
  }

  function receive(value: unknown) {
    if (Array.isArray(value)) {
      colors = value.filter((item): item is Color =>
        item && typeof item.name === "string" &&
        typeof item.hex === "string" && /^#[0-9a-f]{6}$/i.test(item.hex),
      );
    }
    showColors();
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;

    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    const hex = String(data.get("color") ?? "").toUpperCase();
    if (!name || !/^#[0-9A-F]{6}$/.test(hex)) return;

    button.disabled = true;
    try {
      const next = [...colors, { name, hex }];
      await ui.storage.set(key, next);
      receive(next);
      form.reset();
      status.textContent = "Цвет сохранён";
    } catch {
      status.textContent = "Не удалось сохранить цвет. Попробуйте ещё раз.";
    } finally {
      button.disabled = false;
    }
  });

  ui.storage.subscribe(key, receive);
  try {
    receive(await ui.storage.get(key));
    button.disabled = false;
  } catch {
    status.textContent = "Не удалось загрузить палитру. Откройте чат заново.";
  }
}