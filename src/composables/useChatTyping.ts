import { onScopeDispose, reactive, watch } from "vue";
import { api } from "@/api/client";
import { useDeviceNamesStore } from "@/stores/deviceNames";

const REFRESH_INTERVAL = 1500;
const IDLE_TIMEOUT = 2500;
const PEER_TIMEOUT = 5000;

export function useChatTyping(activeChatId: () => string) {
  const deviceNames = useDeviceNamesStore();
  const peers = reactive(new Map<string, ReturnType<typeof setTimeout>>());
  let localChatId: string | undefined;
  let lastSentAt = 0;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;

  function publish(chatId: string, typing: boolean) {
    if (api.status.value === "open") {
      void api.request("message:typing", { chatId, typing }).catch(() => {});
    }
  }

  function stopTyping() {
    clearTimeout(idleTimer);
    if (localChatId) publish(localChatId, false);
    localChatId = undefined;
    lastSentAt = 0;
  }

  function onTyping(hasText: boolean) {
    const chatId = activeChatId();
    if (!chatId || !hasText) {
      stopTyping();
      return;
    }
    const now = performance.now();
    if (localChatId !== chatId || now - lastSentAt >= REFRESH_INTERVAL) {
      publish(chatId, true);
      localChatId = chatId;
      lastSentAt = now;
    }
    clearTimeout(idleTimer);
    idleTimer = setTimeout(stopTyping, IDLE_TIMEOUT);
  }

  function clearPeers() {
    peers.forEach(timer => clearTimeout(timer));
    peers.clear();
  }

  const unsubscribe = api.on("message:typing", ({ chatId, deviceId, hostname, typing }) => {
    if (chatId !== activeChatId()) return;
    clearTimeout(peers.get(deviceId));
    if (typing) {
      deviceNames.remember(deviceId, hostname);
      // Keep the indicator temporary even if the other device disconnects.
      peers.set(deviceId, setTimeout(() => peers.delete(deviceId), PEER_TIMEOUT));
    } else {
      peers.delete(deviceId);
    }
  });

  watch(activeChatId, () => {
    stopTyping();
    clearPeers();
  }, { flush: "sync" });

  watch(api.status, status => {
    if (status !== "open") {
      stopTyping();
      clearPeers();
    }
  });

  onScopeDispose(() => {
    stopTyping();
    clearPeers();
    unsubscribe();
  });

  return { peers, onTyping, stopTyping };
}
