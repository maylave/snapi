# Пакеты Snapi v1

Скопируйте эту папку в отдельный проект. Пакет содержит один TypeScript-модуль. Его default export получает корневой DOM-элемент, сведения о чате и API. Доступны HTML, CSS, обработчики событий и компоненты темы Snapi. Типы можно подключить через import type. Для внешних библиотек предварительно соберите код в один модуль.

Пример файла notes.ts:

```ts
import type { Render } from "./index";
const render: Render = async (root, chat, ui) => {
  const note = ui.input("Заметка", "Текст заметки");
  const previous = await ui.storage.get("note");
  if (typeof previous === "string") note.value = previous;
  const status = document.createElement("p");
  const save = ui.button("Сохранить", async () => {
    try {
      await ui.storage.set("note", note.value);
      status.textContent = "Сохранено";
    } catch (error) { status.textContent = String(error); }
  });
  root.append(ui.card(chat.label, ui.stack(note, save, status)));
};
export default render;
```

Упаковка с помощью Node.js:

```sh
node pack.mjs my.notes "Заметки" notes.ts notes.json
```

В разделе «Плагины» выберите полученный JSON. Затем нажмите правой кнопкой на чат и выберите «Заметки». При повторном импорте с тем же id пакет обновится. Данные привязаны к id пакета и чата, поэтому используйте прежний id при обновлении.

Ключ хранилища содержит от 1 до 80 букв латиницы, цифр, дефисов или подчёркиваний. Значения сериализуются в JSON. get возвращает undefined для отсутствующего ключа, set подтверждается после ответа сервера, subscribe возвращает функцию отписки. Интерфейс работает в отдельном iframe с ограниченными правами. Пакеты и их включение хранятся в профиле интерфейса, данные чатов записываются через сервер Snapi. Для оформления доступны --color-background, --color-on-surface и --color-accent.

## Плагин в ZIP

Поместите manifest.json в корень архива. Файлы кода могут находиться в подпапках. Пример манифеста:

```json
{
  "apiVersion": 1,
  "id": "my.notes",
  "name": "Заметки",
  "description": "Сохраняйте мысли в чате.",
  "scripts": ["lib/format.ts"],
  "entry": "notes.ts"
}
```

scripts можно пропустить. Вспомогательные скрипты объявляют функции в общей области видимости. Загрузчик объединяет их в указанном порядке перед entry, где находится export default. Импорты между файлами требуют предварительной сборки. Ограничение размера архива и его распакованного содержимого составляет 2 МБ. Для установки нажмите «Загрузить пакет» в каталоге плагинов.