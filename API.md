# Snapi Plugin API — предварительная версия

Встроенные плагины Snapi подключаются как модули TypeScript внутри исходного проекта. SDK экспортирует `coreApi` и тип `SnapiCoreAPI` из [src/services/plugins/api/index.ts](src/services/plugins/api/index.ts). Для разработки достаточно форка или локальной копии проекта.

## Первый плагин

Создайте `src/plugins/HelloPlugin.ts`:

```ts
import { coreApi } from "@/services/plugins/api";

const action = "example.hello.insert";

export function activateHelloPlugin() {
  coreApi.hotkeys.register({
    action,
    label: "Вставить приветствие",
    key: "h",
    alt: true,
    callback: () => coreApi.input.insertText("Привет из плагина!"),
  });
}

export function deactivateHelloPlugin() {
  coreApi.hotkeys.unregister(action);
}
```

Импортируйте `activateHelloPlugin` в [src/main.ts](src/main.ts) и вызовите её после `app.use(pinia)`. Запустите приложение, откройте чат и нажмите **Alt+H**. Текст должен появиться в поле ввода. При отключении плагина вызовите функцию деактивации.

## Доступные интерфейсы

| Интерфейс | Возможности |
| --- | --- |
| [`coreApi.hotkeys`](src/services/plugins/api/hotkeys.ts) | `register(definition)` и `unregister(action)`. Определение содержит `action`, `label`, `key`, `callback` и необязательные модификаторы `ctrl`, `shift`, `alt`, `meta`. |
| [`coreApi.input`](src/services/plugins/api/input.ts) | Чтение и изменение черновика через `getText`, `setText`, `insertText`. Управление вложениями через `addAttachment`, `removeAttachment`, `clearAttachments`. Управление панелями через `openPanel`, `closePanel`, `getActivePanel`. |
| [`coreApi.modal`](src/services/plugins/api/modal.ts) | Регистрация Vue-компонента через `registerModal(id, component, options?)`. Управление окном через `openModal`, `closeModal`, `toggleModal`. Проверка регистрации через `hasModal` и `getRegisteredModals`. Удаление через `unregisterModal(id)`. |

Чтобы добавить пункт в меню «Плюс», вызовите `coreApi.input.registerInputFeature` с полями `id`, `label`, `icon` и `panelComponent`. Панель может отправить события `close` и `confirm`. Необязательная функция `formatAttachment(payload)` преобразует данные подтверждения во вложение без поля `id`. При отключении вызовите `unregisterInputFeature(id)`. [Пример панели](src/plugins/CalculatorPlugin.ts)

Используйте собственный префикс для идентификаторов модальных окон, панелей и действий, чтобы избежать коллизий. При деактивации закройте открытые окна и панели и снимите регистрации, созданные плагином.

## Перед распространением плагинов

Текущий способ подключения выполняет код плагина в контексте приложения. Используйте модули из доверенных источников. Встроенные примеры активируются в `main.ts`. Пакеты JSON можно добавить после сборки через локальный каталог.

[`codeAPI`](src/services/plugins/api/code.ts) пока находится внутри приложения. Хранилище, блоки сообщений, виджеты, тема и события описаны в [черновике спецификации](docs/API.md).

## Загрузка после сборки

В магазине нажмите «Загрузить плагин», выберите JSON и нажмите «Установить» на карточке. Формат версии 1 поддерживает команду вставки текста в черновик через Alt и букву. Поля и готовый пакет приведены в [примере «Быстрый ответ»](examples/plugins/quick-reply/quick-reply.json). После установки откройте чат и нажмите Alt+J.

Каталог и состояние установки сохраняются в профиле приложения. Повторный импорт с тем же id заменяет пакет и возвращает его в каталог для установки.

## JavaScript и TypeScript

В магазине можно выбрать отдельный файл JS, MJS или TS. Первая строка содержит комментарий `// @snapi` с JSON-описанием. Поле `shortcut.key` задаёт букву сочетания с Alt. Экспортируйте функцию по умолчанию, которая возвращает текст для черновика или Promise со строкой. Snapi преобразует TypeScript при импорте и запускает команду в изолированном окне. Для модулей с зависимостями предварительно соберите один автономный JS-файл.

[Пример даты на JavaScript](examples/plugins/today-js/today.js) · [Пример времени на TypeScript](examples/plugins/time-ts/time.ts)
## Панели в меню чата

Добавьте в JS- или TS-манифест поле `buttons`, массив подписей кнопок. После установки в меню «＋» появится пункт с названием плагина. Сочетание клавиш открывает ту же панель. При выборе кнопки Snapi передаёт её подпись в функцию по умолчанию и добавляет результат в черновик. [Пример панели](examples/plugins/reply-panel/reply-panel.js).
