export type MessageContentType =
  | "text"
  | "file"
  | "sticker"
  | "color"
  | "code"
  | "image"
  | "audio"
  | "video"
  | "checklist"
  | "poll";
export type AnyMessageContent =
  | FileContent
  | TextContent
  | ColorContent
  | CodeContent;
export interface message {
  chatId: string;
  content: AnyMessageContent[];
}
export interface MessageContent {
  type: MessageContentType;
}
export interface FileContent extends MessageContent {
  type: "file";
  name: string;
  size: string;
}
export interface TextContent extends MessageContent {
  type: "text";
  text: string;
}
export interface ColorContent extends MessageContent {
  type: "color";
  value: string;
  label?: string;
}
export interface CodeContent extends MessageContent {
  type: "code";
  language: string;
  fileName: string;
}
export interface ImageContent extends MessageContent {
  type: "image";
}
export interface AudioContent extends MessageContent {
  type: "audio";
}
export interface VideoContent extends MessageContent {
  type: "video";
}

export interface ChecklistItem {
  id: string;
  text: string;
  isChecked: boolean;
}
export interface ChecklistContent extends MessageContent {
  type: "checklist";
  items: ChecklistItem[];
}

export interface PollOption {
  id: string;
  text: string;

  isSelected?: boolean;
}

export interface PollContent extends MessageContent {
  type: "poll";
  question: string;
  options: PollOption[];
  allowMultiple?: boolean;
}
