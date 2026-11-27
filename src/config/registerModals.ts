import {catalog,enabled} from "@/services/plugins/catalog";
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
  for(const p of catalog){
    const modal=p.modal;if(!modal)continue;
    watch(()=>enabled(p),on=>{
      if(on){store.register({id:modal.id,component:defineAsyncComponent(modal.load)});globalHotkeyRegistry.register({action:modal.action,label:p.name,key:modal.key,alt:true,callback:()=>store.toggle(modal.id)})}
      else{globalHotkeyRegistry.unregister(modal.action);store.unregister(modal.id)}
    },{immediate:true});
  }
  store.register({ id: "editNode", component: EditNodeModal });
  store.register({ id: "global-search", component: GlobalSearch });
  store.register({ id: "code-modal", component: CodePreview });
  store.register({ id: "image-modal", component: imageModal });
}
