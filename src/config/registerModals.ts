import { globalHotkeyRegistry } from "@/services/plugins/HotkeyRegistry";
// src/config/registerModals.ts
import { useModalStore } from "@/stores/appModal";
import SettingsModal from "@/components/modals/settings/SettingsModal.vue";
import { defineAsyncComponent, watch } from "vue";
import { pluginState } from "@/services/plugins/packs";
import EditNodeModal from "@/components/modals/EditNodeModal.vue";

import imageModal from "@/components/modals/chat/imageModal.vue";
import GlobalSearch from "@/components/modals/GlobalSearch.vue";
import CodePreview from "@/components/modals/CodePreview.vue";
export function registerModals() {
  const store = useModalStore();

  store.register({ id: "settings", component: SettingsModal });
  watch(() => pluginState.value.editor, enabled => {
    if (enabled) {
      globalHotkeyRegistry.register({action:"toggle_editor",label:"Открыть редактор заметок",key:"e",alt:true,callback:()=>store.toggle("Editor")});
      store.register({ id: "Editor", component: defineAsyncComponent(() => import("../../packages/workspace-tools/EditorModal.vue")) });
    } else {
      globalHotkeyRegistry.unregister("toggle_editor");
      store.unregister("Editor");
    }
  }, {immediate:true});
  store.register({ id: "editNode", component: EditNodeModal });
  store.register({ id: "global-search", component: GlobalSearch });
  store.register({ id: "code-modal", component: CodePreview });
  store.register({ id: "image-modal", component: imageModal });
}
