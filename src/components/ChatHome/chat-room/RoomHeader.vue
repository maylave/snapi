
<!-- src/components/ChatHome/chat/ChatHeader.vue -->

<script setup lang="ts">
import PeerIndicator from "../layout/PeerIndicator.vue";
import { ref, computed, onBeforeUnmount, watch } from "vue";
import { ArrowLeft, ScanSearch, Search, X } from "lucide-vue-next";

import { useAppStore } from "@/stores/appLayout";
import { useNodeStore } from "@/stores/node";
import { useModalStore } from "@/stores/appModal";

import type { useRoomSearch } from "./useRoomSearch";
import type { HistorySearchHit } from "@/api/protocol";
import UiNodeAvatar from "@/components/ui/UiNodeAvatar.vue";

// ========================================
// PROPS
// ========================================

interface Props {
  title?: string;
  search: ReturnType<typeof useRoomSearch>;
}

const props = defineProps<Props>();

// ========================================
// STORES
// ========================================

const appStore = useAppStore();
const nodeStore = useNodeStore();
const modalStore = useModalStore();

// ========================================
// MOBILE
// ========================================

const media = window.matchMedia("(max-width: 767px)");
const mobile = ref(media.matches);

const drawerOpen = computed(
  () =>
    mobile.value &&
    (
      appStore.isLeftSidebarOpen ||
      appStore.isRightSidebarOpen
    )
);

const conversation = computed(
  () => !!nodeStore.activeChatId
);

const updateMobile = (event: MediaQueryListEvent) => {
  mobile.value = event.matches;
};

media.addEventListener("change", updateMobile);

onBeforeUnmount(() => {
  media.removeEventListener("change", updateMobile);
});

// ========================================
// NAVIGATION
// ========================================

const returnToChats = (): void => {
  if (!mobile.value) return;

  if (modalStore.activeId) {
    modalStore.close();
    return;
  }

  appStore.setRightSidebar(false);
  appStore.setLeftSidebar(true);
};

const toggleRightInfo = (): void => {
  appStore.toggleRightSidebar();
};

// ========================================
// ACTIVE CHAT
// ========================================

const activeNode = computed(() =>
  nodeStore.nodes.find(
    (node) =>
      node.id === nodeStore.activeChatId &&
      node.type === "chat"
  )
);

const chatMeta = computed(
  () => activeNode.value?.metaDate?.chat
);

const displayTitle = computed(
  () => props.title ?? activeNode.value?.label ?? "Чат"
);

// ========================================
// SEARCH
// ========================================

const {
  query: searchQuery, term: searchTerm, hits: searchHits,
  selected: selectedHit, move: moveSearch, open: openSearchHit,
} = props.search;
const isSearchFocused = ref(false);
const searchInput = ref<HTMLInputElement | null>(null);

const isExpanded = computed(
  () =>
    isSearchFocused.value ||
    searchQuery.value.length > 0
);

const activateSearch = (): void => {
  searchInput.value?.focus();
};

function handleSearchFocusOut(event: FocusEvent) {
  const section = event.currentTarget as HTMLElement;
  if (!(event.relatedTarget instanceof Node) || !section.contains(event.relatedTarget)) {
    isSearchFocused.value = false;
  }
}

async function chooseSearchHit(hit?: HistorySearchHit) {
  if (await openSearchHit(hit)) closeSearch();
}

watch(selectedHit, index => {
  document.getElementById("room-search-hit-" + index)?.scrollIntoView({ block: "nearest" });
}, { flush: "post" });

const clearSearch = (): void => {
  searchQuery.value = "";

  searchInput.value?.focus();
};

const closeSearch = (): void => {
  searchQuery.value = "";

  searchInput.value?.blur();
  isSearchFocused.value = false;
};

// ========================================
// COMMON TAILWIND STYLES
// ========================================

const glassClass = `
  liquid-glass
  box-border
  flex items-center
  h-12
  rounded-full
  border
  border-[var(--header-border)]
  bg-[var(--header-glass-bg)]
  text-[var(--header-text)]
  backdrop-blur-xl
  shadow-md
  transition-all
  duration-[var(--header-anim,250ms)]
  ease-out
  motion-reduce:transition-none
`;

const hoverClass = `
  hover:bg-[color-mix(in_srgb,var(--header-glass-bg),var(--header-hover))]
  active:bg-[var(--header-glass-bg-focus)]
  active:border-[var(--header-border-focus)]
  focus-visible:outline-2
  focus-visible:outline-[var(--header-border-focus)]
  focus-visible:outline-offset-2
`;

const iconClass = `
  shrink-0
  text-[var(--header-icon)]
  transition-colors
  duration-200
  motion-reduce:transition-none
`;
</script>

<template>
  <header
    class="chat-room-header w-full min-w-0 px-2 py-3 md:px-0 md:py-5"
  >
    <div
      class="flex w-full min-w-0 items-center gap-1.5 md:gap-3"
    >

      <!-- BACK BUTTON -->

      <button
        v-if="mobile && !drawerOpen && conversation"
        type="button"
        :class="[glassClass, hoverClass]"
        class="
          size-12 shrink-0
          justify-center
          cursor-pointer
          active:scale-95
        "
        aria-label="Назад к чатам"
        title="Назад к чатам"
        @click="returnToChats"
      >
        <ArrowLeft
          :size="22"
          :stroke-width="2"
          :class="iconClass"
        />
      </button>

      <!-- CHAT TITLE -->

      <h3
        :class="[glassClass, hoverClass]"
        class="
          relative
          m-0 min-w-0 flex-1
          gap-2 md:gap-3
          p-[3px] pr-4
          overflow-hidden
          cursor-pointer
          text-[15px] md:text-base
          font-medium
          tracking-tight
          select-none
        "
        role="button"
        tabindex="0"
        :aria-expanded="appStore.isRightSidebarOpen"
        @click="toggleRightInfo"
        @keydown.enter.prevent="toggleRightInfo"
        @keydown.space.prevent="toggleRightInfo"
      >

        <!-- AVATAR -->

        <div
          class="
            flex size-10 shrink-0
            items-center justify-center
            overflow-hidden rounded-full
            border border-white/10
          "
        >
          <UiNodeAvatar
            class="!rounded-full"
            :label="displayTitle"
            :icon="chatMeta?.icon"
            :color="chatMeta?.iconColor"
            :image-url="chatMeta?.avatarUrl"
            :size="40"
          />
        </div>

        <!-- TITLE -->

        <span class="min-w-0 flex-1 truncate">
          {{ displayTitle }}
        </span>

      </h3>

      <button v-if="mobile && !drawerOpen" type="button" :class="[glassClass, hoverClass]"
        class="size-10 shrink-0 justify-center" aria-label="Глобальный поиск" title="Глобальный поиск"
        @click="modalStore.open('global-search')">
        <ScanSearch :size="19" :class="iconClass" aria-hidden="true" />
      </button>

      <!-- SEARCH -->
      <div class="relative min-w-0 shrink-0" @focusin="isSearchFocused = true" @focusout="handleSearchFocusOut">
      <div
        :class="[
          glassClass,
          isExpanded
            ? `
              w-[var(--header-search-width-open,280px)]
              max-w-[36vw] md:max-w-none
              pr-1.5 md:pr-3
            `
            : `
              w-12
              md:w-[var(--header-search-width,48px)]
            `,
          isSearchFocused
            ? `
              !bg-[var(--header-glass-bg-focus)]
              !border-[var(--header-border-focus)]
              !shadow-[0_10px_15px_var(--header-glow-focus)]
            `
            : `
              hover:bg-[color-mix(in_srgb,var(--header-glass-bg),var(--header-hover))]
            `
        ]"
        class="
          relative min-w-0 shrink-0
          overflow-hidden cursor-text
        "
        @click="activateSearch"
      >

        <!-- SEARCH ICON -->

        <button
          type="button"
          class="
            flex h-full shrink-0
            items-center justify-center
            rounded-full
            cursor-pointer
            bg-transparent
            transition-all duration-200
            motion-reduce:transition-none
          "
          :class="
            isExpanded
              ? 'w-8 md:w-[46px]'
              : 'w-[46px]'
          "
          aria-label="Поиск по чату"
          @click.stop="activateSearch"
        >
          <Search
            :size="20"
            :stroke-width="2"
            :class="[
              iconClass,
              isSearchFocused
                ? '!text-[var(--header-icon-active)]'
                : ''
            ]"
          />
        </button>

        <!-- SEARCH INPUT -->

        <input
          ref="searchInput"
          v-model="searchQuery"
          type="text"
          placeholder="Текст, #тег или ★"
          aria-label="Поиск по чату"
          autocomplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-controls="room-search-results"
          :aria-expanded="!!searchTerm"
          :aria-activedescendant="isSearchFocused && searchHits.length ? 'room-search-hit-' + selectedHit : undefined"
          class="
            w-0 min-w-0
            border-0 bg-transparent p-0
            outline-none
            text-[13px] md:text-sm
            text-[var(--header-text)]
            placeholder:text-[var(--header-placeholder)]
            transition-opacity duration-200
            motion-reduce:transition-none
          "
          :class="
            isExpanded
              ? 'flex-1 opacity-100 delay-75'
              : 'pointer-events-none opacity-0'
          "
          @keydown.down.prevent="moveSearch(1)"
          @keydown.up.prevent="moveSearch(-1)"
          @keydown.enter.prevent="chooseSearchHit()"
          @keydown.esc.stop="closeSearch"
        />

        <!-- CLEAR BUTTON -->

        <button
          v-if="searchQuery"
          type="button"
          aria-label="Очистить поиск"
          class="
            flex size-[22px] md:size-[26px]
            shrink-0 items-center justify-center
            rounded-full
            cursor-pointer
            bg-transparent
            text-[var(--header-icon)]
            hover:text-[var(--header-icon-hover)]
            hover:bg-[var(--header-hover)]
            active:scale-90
            transition-all duration-200
            motion-reduce:transition-none
          "
          @click.stop="clearSearch"
        >
          <X :size="16" />
        </button>

      </div>

      </div>

      <PeerIndicator class="relative shrink-0" />
    </div>
  </header>
</template>
