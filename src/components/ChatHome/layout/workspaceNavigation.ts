import { shallowRef } from "vue";

export const workspaceNavigation = shallowRef<{
  chatId: string;
  action: "code" | "messages" | "workspace";
}>();
