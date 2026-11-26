// src/config/codeLanguages.ts

// Ваш расширенный маппинг расширений
export const extensionToLanguage: Record<string, string> = {
  ts: "typescript",
  tsx: "tsx",
  js: "javascript",
  jsx: "jsx",
  vue: "vue",
  py: "python",
  json: "json",
  html: "html",
  css: "css",
  scss: "scss",
  md: "markdown",
  yml: "yaml",
  yaml: "yaml",
  sh: "bash",
  bash: "bash",
  sql: "sql",
  php: "php",
  go: "go",
  rs: "rust",
  java: "java",
  c: "c",
  cpp: "cpp",
  cs: "csharp",
  lua: "lua",
  xml: "xml",
  txt: "plaintext",
};

// Инвертируем маппинг для получения расширения по языку
const languageToExtension: Record<string, string> = Object.entries(
  extensionToLanguage,
).reduce(
  (acc, [ext, lang]) => {
    if (!acc[lang]) acc[lang] = ext;
    return acc;
  },
  {} as Record<string, string>,
);

// Базовый список популярных языков для селектов
const popularLanguagesList = [
  "auto",
  "javascript",
  "typescript",
  "python",
  "html",
  "css",
  "json",
  "sql",
  "bash",
  "cpp",
  "rust",
];

// Реестр, куда плагины смогут добавлять свои языки на лету
class CodeLanguageRegistry {
  private customExtensions = new Map<string, string>();
  private customLanguages: string[] = [];

  /** Зарегистрировать новый язык через плагин */
  registerLanguage(langId: string, fileExtension: string) {
    this.customExtensions.set(
      langId.toLowerCase(),
      fileExtension.toLowerCase(),
    );
    if (
      !this.customLanguages.includes(langId) &&
      !popularLanguagesList.includes(langId)
    ) {
      this.customLanguages.push(langId);
    }
  }

  /** Удалить язык при деактивации плагина */
  unregisterLanguage(langId: string) {
    this.customExtensions.delete(langId.toLowerCase());
    this.customLanguages = this.customLanguages.filter((l) => l !== langId);
  }

  /** Получить расширение файла для языка (с учетом плагинов) */
  getExtension(language: string): string {
    const lang = language.toLowerCase();
    if (this.customExtensions.has(lang)) {
      return this.customExtensions.get(lang)!;
    }
    return languageToExtension[lang] || "txt";
  }

  /** Получить полный список доступных языков для UI-селектов */
  getPopularLanguages(): string[] {
    return [...popularLanguagesList, ...this.customLanguages];
  }
}

export const codeLanguageRegistry = new CodeLanguageRegistry();

// Экспортируем статическую карту для обратной совместимости, если где-то еще используется
export const LANGUAGE_EXTENSIONS = new Proxy(languageToExtension, {
  get(target, prop: string) {
    return codeLanguageRegistry.getExtension(prop);
  },
});
