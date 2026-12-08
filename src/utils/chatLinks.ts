export type ChatLink = { chatId: string; messageId?: string };

const id = "[A-Za-z0-9_-]{1,160}";
const pattern = new RegExp(`snapi://chat/(${id})(?:/message/(${id}))?(?![A-Za-z0-9_/-])`, "g");

export function chatLink(chatId: string, messageId?: string) {
  return `snapi://chat/${chatId}${messageId ? `/message/${messageId}` : ""}`;
}

export function splitChatLinks(text: string): Array<{ text: string; target?: ChatLink }> {
  const segments: Array<{ text: string; target?: ChatLink }> = [];
  let end = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    const chatId = match[1];
    if (!chatId) continue;
    if (start > end) segments.push({ text: text.slice(end, start) });
    segments.push({ text: match[0], target: { chatId, ...(match[2] ? { messageId: match[2] } : {}) } });
    end = start + match[0].length;
  }
  if (end < text.length) segments.push({ text: text.slice(end) });
  return segments;
}
