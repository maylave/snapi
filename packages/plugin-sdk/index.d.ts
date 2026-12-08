export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
export type AttachmentKind = "all" | "image" | "video" | "audio" | "file" | "link" | "code" |
  "table" | "checklist" | "poll" | "canvas" | "sticker";

export interface SnapiUI {
  navigation: {
    /** Open the Snapi search window with an optional local search term. */
    search(term?: string): Promise<boolean>;
    /** Open attachments for the current chat, optionally filtered by type. */
    attachments(kind?: AttachmentKind): Promise<boolean>;
  };
  readonly settings: Readonly<Record<string, string | number | boolean>>;
  storage: {
    get(key:string):Promise<Json | undefined>;
    set(key:string,value:Json):Promise<void>;
    subscribe(key:string,listener:(value:Json | undefined)=>void):()=>void;
  };
  notifications: {
    send(channel: string, payload: { title: string; body: string; variant?: "info" | "success" | "warning" | "error" }): Promise<boolean>;
  };
  input(label:string,placeholder?:string):HTMLInputElement;
  button(label:string,onClick?:()=>void):HTMLButtonElement;
  card(title:string,...children:Node[]):HTMLElement;
  toolbar(...children:Node[]):HTMLDivElement;
  badge(text:string):HTMLSpanElement;
  stack(...children:Node[]):HTMLDivElement;
}
export type Render = (root:HTMLElement,chat:{label:string},ui:SnapiUI)=>void | Promise<void>;
