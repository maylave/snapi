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
import CodeModal from "@/components/modals/chat/codeModal.vue";
import { api } from "@/api/client";
import PeerRelationshipModal from "@/components/modals/chat/PeerRelationshipModal.vue";
import ForwardMessageModal from "@/components/modals/chat/ForwardMessageModal.vue";

export function registerModals() {
  const store = useModalStore();

  store.register({ id: "settings", component: SettingsModal });
  store.register({ id: "peer-relationship", component: PeerRelationshipModal });
  let invitation: { deviceId: string; name: string; contact: boolean; reply: true } | undefined;
  function showInvitation() {
    if (store.activeId || !invitation) return;
    const next = invitation;
    invitation = undefined;
    store.open("peer-relationship", next);
  }
  api.on("device:invitation", ({ device, contact }) => {
    if (store.activeId === "peer-relationship" &&
        (store.payload as { deviceId?: string } | null)?.deviceId === device.deviceId) return;
    invitation = { deviceId: device.deviceId, name: device.hostname || "Устройство " + device.deviceId.slice(-6), contact, reply: true };
    showInvitation();
  });
  watch(() => store.activeId, showInvitation);
  for(const p of catalog){
    const modal=p.modal;if(!modal)continue;
    watch(()=>enabled(p),on=>{
      if(on){store.register({id:modal.id,component:defineAsyncComponent(modal.load)});globalHotkeyRegistry.register({action:modal.action,label:p.name,key:modal.key,alt:true,callback:()=>store.toggle(modal.id)})}
      else{globalHotkeyRegistry.unregister(modal.action);store.unregister(modal.id)}
    },{immediate:true});
  }
  store.register({ id: "editNode", component: EditNodeModal });
  store.register({ id: "global-search", component: GlobalSearch });
  store.register({ id: "code-modal", component: CodeModal });
  store.register({ id: "forward-message", component: ForwardMessageModal });
  store.register({ id: "image-modal", component: imageModal });
}
