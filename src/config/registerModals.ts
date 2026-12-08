import { api } from "@/api/client";
import EditNodeModal from "@/components/modals/EditNodeModal.vue";
import GlobalSearch from "@/components/modals/GlobalSearch.vue";
import ForwardMessageModal from "@/components/modals/chat/ForwardMessageModal.vue";
import PeerRelationshipModal from "@/components/modals/chat/PeerRelationshipModal.vue";
import CodeModal from "@/components/modals/chat/codeModal.vue";
import AttachmentPreviewModal from "@/components/modals/chat/AttachmentPreviewModal.vue";
import ImageModal from "@/components/modals/chat/imageModal.vue";
import SettingsModal from "@/components/modals/settings/SettingsModal.vue";
import { globalHotkeyRegistry } from "@/services/plugins/HotkeyRegistry";
import { catalog, enabled } from "@/services/plugins/catalog";
import { useModalStore } from "@/stores/appModal";
import type { ModalDefinition } from "@/types/modal";
import { PEER_RELATIONSHIP_ID, listenForDeviceInvitations, registerPluginModals } from "./modalRegistration";

const builtInModals: ModalDefinition[] = [
  { id: "settings", component: SettingsModal },
  { id: PEER_RELATIONSHIP_ID, component: PeerRelationshipModal },
  { id: "editNode", component: EditNodeModal },
  { id: "global-search", component: GlobalSearch },
  { id: "code-modal", component: CodeModal },
  { id: "forward-message", component: ForwardMessageModal },
  { id: "image-modal", component: ImageModal },
  { id: "attachment-preview", component: AttachmentPreviewModal },
];

export function registerModals() {
  const store = useModalStore();
  for (const modal of builtInModals) store.register(modal);
  registerPluginModals(store);
  listenForDeviceInvitations(store);
}
