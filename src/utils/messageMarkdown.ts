import type { Message, AnyMessageContent } from "@/types/message";
import { chatLink } from "./chatLinks";
import { attachmentDownloadUrl, fileUrl, uploadFile } from "@/api/files";

export function tableMarkdown(rows: string[][]) {
  if (!rows.length) return "";
  const row = (cells: string[]) => "| " + cells.map(cell => cell.replace(/\|/g, "\\|").replace(/\r?\n/g, " ")).join(" | ") + " |";
  return [row(rows[0]!), row(rows[0]!.map(() => "---")), ...rows.slice(1).map(row)].join("\n");
}

function blockMarkdown(block: AnyMessageContent, message: Message): string {
  if (block.type === "text" && "text" in block) {
    const prefix = /^h[1-6]$/.test(block.variant ?? "") ? "#".repeat(Number(block.variant.slice(1))) + " " : "";
    return prefix + block.text;
  }
  if (block.type === "checklist" && "items" in block) {
    const lines = block.items.map((item: {text: string; isChecked: boolean}, index: number) => {
      const prefix = block.style === "number" ? (index + 1) + "." : block.style === "bullet" ? "-" : item.isChecked ? "- [x]" : "- [ ]";
      return prefix + " " + item.text;
    });
    return [block.title, ...lines].filter(Boolean).join("\n");
  }
  if (block.type === "table" && "rows" in block) return tableMarkdown(block.rows);
  if (block.type === "divider") return "---";
  if (block.type === "color" && "value" in block) return [block.label, block.value].filter(Boolean).join(" ");
  if (["image", "file", "audio", "video", "sticker"].includes(block.type)) {
    const label = ("name" in block && block.name) || ("alt" in block && block.alt) || block.type;
    return "[" + String(label).replace(/[\[\]\\]/g, "\\$&") + "](" + chatLink(message.chatId, message.id) + ")";
  }
  return "~~~~json\n" + JSON.stringify(block, null, 2) + "\n~~~~";
}

export async function saveMessageMarkdown(message: Message) {
  const text = message.content.filter(block => block.type !== "code").map(block => blockMarkdown(block, message)).join("\n\n");
  const file = new File([text], "Snapi-" + message.id + ".md", { type: "text/markdown" });
  const link = document.createElement("a");
  const nativeDownload = /Android/i.test(navigator.userAgent) && "__TAURI_INTERNALS__" in window;
  link.href = nativeDownload ? attachmentDownloadUrl(fileUrl((await uploadFile(file)).id)) : URL.createObjectURL(file);
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  if (!nativeDownload) setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
