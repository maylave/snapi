import type { AppNode } from "@/types/chat";

const concepts = [
  ["work", "работа", "рабочий", "job"],
  ["report", "отчёт", "отчет", "доклад"],
  ["meeting", "встреча", "совещание"],
  ["shopping", "покупки", "купить", "магазин", "groceries"],
  ["study", "учёба", "учеба", "homework", "задание", "урок", "lesson"],
  ["questions", "вопросы", "вопрос", "question"],
  ["feedback", "отзывы", "отзыв", "review"],
  ["backup", "бэкап", "бекап", "резервная", "резервный"],
];
const aliases = new Map(concepts.flatMap(group => group.map(word => [word, group[0]] as const)));

function words(text: string) {
  return text.normalize("NFKC").toLowerCase().replaceAll("ё", "е").match(/[\p{L}\p{N}]+/gu) ?? [];
}

function features(text: string) {
  const tokens = new Set<string>();
  for (const word of words(text).slice(0, 256)) {
    if (word.length < 2) continue;
    const canonical = aliases.get(word) ?? word;
    tokens.add(canonical);
    for (let i = 0; i + 3 <= canonical.length; i++) tokens.add("#" + canonical.slice(i, i + 3));
  }
  return tokens;
}

export type ChatMemory = Record<string, string[]>;

export function learnChat(memory: ChatMemory, chatId: string, text: string) {
  const prior = memory[chatId] ?? [];
  memory[chatId] = [...new Set([...features(text), ...prior])].slice(0, 384);
}

export function routeChat(text: string, attachments: string[], nodes: AppNode[], memory: ChatMemory = {}) {
  const message = features([text, ...attachments].join(" "));
  const byId = new Map(nodes.map(node => [node.id, node]));
  const candidates = nodes.filter(node => node.type === "chat");
  const ranked = candidates.map(chat => {
    const path = [chat.label];
    const visited = new Set([chat.id]);
    let parent = chat.parentId;
    while (parent && !visited.has(parent)) {
      visited.add(parent);
      const folder = byId.get(parent);
      if (!folder) break;
      path.unshift(folder.label);
      parent = folder.parentId;
    }
    const labelFeatures = features(chat.label);
    const folderFeatures = features(path.slice(0, -1).join(" "));
    const learned = new Set(memory[chat.id] ?? []);
    let activation = 0;
    for (const token of message) {
      const weight = token.startsWith("#") ? 0.35 : 1;
      if (labelFeatures.has(token)) activation += weight;
      else if (learned.has(token)) activation += weight * 0.7;
      else if (folderFeatures.has(token)) activation += weight * 0.4;
    }
    // A linear output neuron per chat. Its weights come from the current chat tree.
    const score = activation / Math.sqrt(Math.max(1, labelFeatures.size));
    return { id: chat.id, path: path.join(" / "), score };
  }).sort((a, b) => b.score - a.score);

  const first = ranked[0];
  const second = ranked[1];
  const target = first && first.score >= 0.3 && first.score - (second?.score ?? 0) >= 0.14
    ? first : undefined;
  const alternatives = target ? [] : ranked.filter(
    candidate => candidate.score >= 0.3 && first && first.score - candidate.score < 0.14,
  ).slice(0, 3);
  const titleWords = (text.match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, 5);
  const title = Array.from(titleWords.join(" ") || attachments[0] || "Новый чат")
    .slice(0, 48).join("");
  return { target, alternatives, title };
}
