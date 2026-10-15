import { fileUrl, uploadFile } from "@/api/files";
import { formatBytes } from "@/components/editor/editor.blocks";
import type { AnyMessageContent } from "@/types/message";
import type { EditorBlock } from "@/types/editor.types";

export const fileToContent = async (
  file: File,
  alt?: string,
): Promise<AnyMessageContent> => {
  const up = await uploadFile(file);
  const url = fileUrl(up.id);

  if (file.type.startsWith("image/")) {
    return { type: "image", url, fileId: up.id, alt: alt ?? up.name };
  }
  if (file.type.startsWith("video/")) {
    return { type: "video", url, fileId: up.id };
  }
  if (file.type.startsWith("audio/")) {
    return { type: "audio", url, fileId: up.id };
  }
  return {
    type: "file",
    name: up.name,
    size: formatBytes(up.size),
    url,
    fileId: up.id,
  };
};

/** Преобразование блока редактора в формат сообщения */
export const editorBlockToContent = async (
  b: EditorBlock,
): Promise<AnyMessageContent | null> => {
  switch (b.type) {
    case "text":
      if (!b.text.trim()) return null;
      return {
        type: "text",
        text: b.text,
        variant: b.variant,
        align: b.align,
        highlight: b.highlight,
      };

    case "code":
      if (!b.code.trim()) return null;
      return {
        type: "code",
        language: b.language || "plaintext",
        fileName: b.fileName || `snippet.${b.language || "txt"}`,
        code: b.code,
        highlight: b.highlight,
      };

    case "checklist": {
      const items = b.items
        .filter((i) => i.text.trim().length > 0)
        .map((i) => ({ id: i.id, text: i.text, isChecked: i.done }));
      return items.length
        ? { type: "checklist", items, highlight: b.highlight }
        : null;
    }

    case "table": {
      const hasData = b.rows.some((r) => r.some((c) => c.trim().length > 0));
      return hasData
        ? {
            type: "table",
            rows: b.rows.map((r) => [...r]),
            highlight: b.highlight,
          }
        : null;
    }

    case "image":
    case "video":
    case "audio":
    case "file":
      if (!b.file) return null;
      return {
        ...(await fileToContent(b.file, b.name)),
        highlight: b.highlight,
      } as AnyMessageContent;

    case "canvas":
      return {
        type: "canvas",
        height: b.height,
        nodes: structuredClone(b.nodes),
        edges: structuredClone(b.edges),
        strokes: structuredClone(b.strokes),
        highlight: b.highlight,
      };

    case "divider":
      return { type: "divider", highlight: b.highlight };

    default:
      return null;
  }
};
