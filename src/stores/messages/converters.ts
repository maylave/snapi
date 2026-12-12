import { fileUrl, uploadFile } from "@/api/files";
import { formatBytes } from "@/components/editor/editor.blocks";
import type { AnyMessageContent, Message } from "@/types/message";
import type { EditorBlock } from "@/types/editor.types";
import type { ChatAttachment } from "@/config/chatInput";
import { chatTextFileThreshold } from "@/config/chatFileViewers";
import { tableMarkdown } from "@/utils/messageMarkdown";
import { parseChatMarkdown, parseMarkdownDocument } from "@/utils/chatMarkdown";
import { getChatFileViewer, maxSourcePreviewBytes } from "@/config/chatFileViewers";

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

export async function attachmentBlocks(file: File, title?: string): Promise<AnyMessageContent[]> {
  const viewer = getChatFileViewer(file.name);
  if (viewer?.language === "markdown" || file.type.split(";")[0]?.toLowerCase() === "text/markdown") {
    return parseMarkdownDocument(await file.text());
  }
  const original = await fileToContent(file, title);
  if (!viewer || file.size > maxSourcePreviewBytes) return [original];
  const source = await file.text();
  if (!source.trim()) return [original];
  if (viewer.language && viewer.language !== "plaintext") {
    return [{ type: "code", language: viewer.language, fileName: file.name, code: source }, original];
  }
  if (!viewer.language) {
    const blocks = parseChatMarkdown(source);
    if (blocks.some(block => block.type !== "text" || block.variant)) return [...blocks, original];
  }
  return [original];
}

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

/** Сборка контента сообщения из текста инпута и трея вложений */
export const buildContentFromPayload = async (payload: {
  text: string;
  attachments: ChatAttachment[];
}): Promise<AnyMessageContent[]> => {
  const text = payload.text;

  const attachments = await Promise.all(
    payload.attachments.map(async (att): Promise<AnyMessageContent | AnyMessageContent[] | null> => {
      if (att.kind === "code") {
        if (!att.code?.content?.trim()) return null;
        return {
          type: "code",
          language: att.code.language || "plaintext",
          fileName: att.title || "snippet.ts",
          code: att.code.content,
        };
      }
      if (att.kind === "todo" && att.todoList) {
        return {
          type: "checklist",
          title: att.title,
          style: att.listStyle,
          items: att.todoList.map((item) => ({
            id: crypto.randomUUID(),
            text: item.text,
            isChecked: item.done,
          })),
        };
      }
      if (att.kind === "color" && att.color) {
        return { type: "color", value: att.color, label: att.title };
      }
      if (att.kind === "link" && att.url) {
        return {
          type: "text",
          text: `${att.title ? att.title + ": " : ""}${att.url}`,
        };
      }
      if (att.file) return attachmentBlocks(att.file, att.title);
      if (att.savedMedia) return att.savedMedia;
      if (att.kind === "file" && att.title) {
        return {
          type: "file",
          name: att.title,
          size: att.subtitle || "",
          url: att.previewUrl,
        };
      }
      if (att.kind === "voice" && att.previewUrl) {
        return {
          type: "audio",
          url: att.previewUrl,
        };
      }
      return null;
    }),
  );

  const textBlocks = parseChatMarkdown(text);
  const plain = textBlocks.every(block => block.type === "text" && !block.variant);
  const body = text.trim().length > chatTextFileThreshold && plain
    ? [await fileToContent(new File([text], "message.txt", { type: "text/plain" }))]
    : textBlocks;
  return [...body, ...attachments.flat().filter(block => block !== null)];
};

/** Преобразование существующего сообщения в текст инпута и трей вложений для редактирования */
export const messageToChatInputPayload = (
  msg: Message,
): { text: string; attachments: ChatAttachment[] } => {
  let text = "";
  const attachments: ChatAttachment[] = [];

  for (const block of msg.content) {
    if (block.type === "text" && "text" in block) {
      const prefix = /^h[1-6]$/.test(block.variant ?? "") ? "#".repeat(Number(block.variant!.slice(1))) + " " : "";
      const t = prefix + (block.text || "");
      text = text ? `${text}\n${t}` : t;
    } else if (block.type === "table" && "rows" in block) {
      text = [text, tableMarkdown(block.rows)].filter(Boolean).join("\n\n");
    } else if (block.type === "code") {
      const cb = block as any;
      attachments.push({
        id: `att-edit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: "code",
        title: cb.fileName || `Сниппет (${cb.language || "code"})`,
        subtitle: `${(cb.code || "").split("\n").length} стр. · ${(cb.language || "CODE").toUpperCase()}`,
        code: {
          language: cb.language || "javascript",
          content: cb.code || "",
        },
      });
    } else if (block.type === "color") {
      const clr = block as any;
      attachments.push({
        id: `att-edit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: "color",
        title: clr.label || clr.value,
        subtitle: "ЦВЕТ / ПАЛИТРА",
        color: clr.value,
      });
    } else if (block.type === "checklist") {
      const chk = block as any;
      attachments.push({
        id: `att-edit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: "todo",
        title: chk.title || "",
        listStyle: chk.style,
        subtitle: `${chk.items?.length || 0} задач(и)`,
        todoList: (chk.items || []).map((it: any) => ({
          text: it.text || "",
          done: !!it.isChecked,
        })),
      });
    } else if (block.type === "file" || block.type === "image" || block.type === "audio" || block.type === "video") {
      const media = block as NonNullable<ChatAttachment["savedMedia"]>;
      const title = media.type === "file" ? media.name :
        media.type === "image" ? media.alt || "Изображение" :
        media.type === "video" ? "Видео" : "Голосовое сообщение";
      attachments.push({
        id: crypto.randomUUID(),
        kind: media.type === "audio" ? "voice" : "file",
        title,
        subtitle: media.type === "file" ? media.size : undefined,
        previewUrl: media.type === "image" ? media.url : undefined,
        savedMedia: media,
      });
    }
  }

  return { text, attachments };
};
