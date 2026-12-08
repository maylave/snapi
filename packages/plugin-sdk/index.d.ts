export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
export interface SnapiUI {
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
