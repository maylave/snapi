export interface ChatBackground {
  id: string;
  name: string;
  type: "solid" | "gradient" | "pattern" | "image";
  value: string;
  preview?: string;
}
