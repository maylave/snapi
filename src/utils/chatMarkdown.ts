import MarkdownIt from "markdown-it";
import type { TextContent, CodeContent, ChecklistContent, TableContent, TextVariant } from "@/types/message";
import { parseMessageContentWithCode } from "./codeDetection";

type MarkdownBlock = TextContent | CodeContent | ChecklistContent | TableContent;

function parseLines(text: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let paragraph: string[] = [];
  let list: ChecklistContent | undefined;
  function flush() {
    if (paragraph.length) blocks.push({ type: "text", text: paragraph.join("\n") });
    if (list) blocks.push(list);
    paragraph = [];
    list = undefined;
  }
  for (const line of text.split(/\r?\n/)) {
    const heading = /^(#{1,6})[ \t]+(.+)$/.exec(line);
    const item = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[([ xX])\]\s+)?(.+)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({ type: "text", variant: ("h" + heading[1]!.length) as TextVariant, text: heading[2]! });
    } else if (item) {
      const style = item[1] !== undefined ? "task" : /^\s*\d/.test(line) ? "number" : "bullet";
      if (list?.style !== style) {
        flush();
        list = { type: "checklist", style, items: [] };
      }
      list.items.push({ id: crypto.randomUUID(), text: item[2]!, isChecked: item[1]?.toLowerCase() === "x" });
    } else {
      if (list) flush();
      paragraph.push(line);
    }
  }
  flush();
  return blocks.filter(block => block.type !== "text" || block.text.trim());
}

const markdown = new MarkdownIt({ html: false, breaks: true });
markdown.renderer.rules.image = (tokens, index) => markdown.utils.escapeHtml(tokens[index]?.content || "Изображение");

export const renderMarkdown = (text: string) => markdown.render(text);
export const renderMarkdownInline = (text: string) => markdown.renderInline(text);

export function parseMarkdownDocument(text: string): MarkdownBlock[] {
  const tokens = markdown.parse(text, {});
  const lines = text.split(/\r?\n/);
  const blocks: MarkdownBlock[] = [];
  for (const [index, token] of tokens.entries()) {
    if (token.level !== 0 || !token.map) continue;
    const source = lines.slice(...token.map).join("\n");
    if (token.type === "table_open") {
      const rows: string[][] = [];
      for (const cell of tokens.slice(index + 1)) {
        if (cell.type === "table_close") break;
        if (cell.type === "tr_open") rows.push([]);
        if (cell.type === "inline") rows[rows.length - 1]?.push(cell.content);
      }
      blocks.push({ type: "table", rows });
    } else if (token.type === "fence" || token.type === "code_block") {
      blocks.push({ type: "code", language: token.info.trim() || "plaintext", fileName: "", code: token.content });
    } else if (token.type === "heading_open") {
      blocks.push({ type: "text", variant: token.tag as TextVariant, text: tokens[index + 1]?.content ?? "" });
    } else if (token.type.endsWith("list_open") && lines.slice(...token.map).every(line => /^\s*[-*+]\s+\[[ xX]\]\s+/.test(line))) {
      blocks.push(...parseLines(source));
    } else {
      blocks.push({ type: "text", text: source, markdown: true });
    }
  }
  return blocks;
}

export function parseChatMarkdown(text: string): MarkdownBlock[] {
  return parseMessageContentWithCode(text).flatMap((part): MarkdownBlock[] => {
    if (part.type === "text") {
      const source = part.text ?? "";
      if (/\|.*\n[ \t|:-]*---|^> |\*\*|~~|\]\(/m.test(source)) return parseMarkdownDocument(source);
      return parseLines(source);
    }
    return [{ type: "code", language: part.language || "plaintext",
      fileName: part.fileName || "snippet.txt", code: part.code ?? "" }];
  });
}
