import { detectCodeLanguage } from "@/utils/codeDetection";

export const chatTextFileThreshold = 4_000;
export const maxSourcePreviewBytes = 512 * 1024;

type OpenFileViewer = (response: Response, title: string) => Promise<{
  id: string;
  payload: Record<string, unknown>;
}>;

interface FileViewer {
  label: string;
  language?: string;
  open: OpenFileViewer;
}

function sourceViewer(label: string, language?: string): FileViewer {
  const open: OpenFileViewer = async (response, title) => {
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Содержимое файла недоступно");

    let size = 0;
    const decoder = new TextDecoder();
    let code = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxSourcePreviewBytes) {
          await reader.cancel();
          throw new Error("Файл слишком большой для просмотра. Скачайте его.");
        }
        code += decoder.decode(value, { stream: true });
      }
      code += decoder.decode();
    } finally {
      reader.releaseLock();
    }

    return {
      id: "code-modal",
      payload: { title, code, language: language ?? detectCodeLanguage(code) },
    };
  };
  return { label, language, open };
}

export const chatFileViewers: Readonly<Record<string, FileViewer>> = {
  txt: sourceViewer("Текст"),
  log: sourceViewer("Журнал", "plaintext"),
  csv: sourceViewer("CSV", "plaintext"),
  html: sourceViewer("html", "html"),
  htm: sourceViewer("htm", "html"),
  css: sourceViewer("css", "css"),
  scss: sourceViewer("scss", "scss"),
  js: sourceViewer("js", "javascript"),
  mjs: sourceViewer("mjs", "javascript"),
  ts: sourceViewer("ts", "typescript"),
  jsx: sourceViewer("jsx", "jsx"),
  tsx: sourceViewer("tsx", "tsx"),
  json: sourceViewer("json", "json"),
  xml: sourceViewer("xml", "xml"),
  yml: sourceViewer("yml", "yaml"),
  yaml: sourceViewer("yaml", "yaml"),
  markdown: sourceViewer("Markdown", "markdown"),
  md: sourceViewer("md", "markdown"),
  py: sourceViewer("py", "python"),
  go: sourceViewer("go", "go"),
  rs: sourceViewer("rs", "rust"),
  sql: sourceViewer("sql", "sql"),
  sh: sourceViewer("sh", "bash"),
  vue: sourceViewer("vue", "vue"),
};

export function getChatFileViewer(name: string): FileViewer | undefined {
  const extension = name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
  if (extension && Object.prototype.hasOwnProperty.call(chatFileViewers, extension)) {
    return chatFileViewers[extension];
  }
}
