<!-- src/components/ChatHome/sidebar/ChatList.vue -->
<script setup lang="ts">
import { onClickOutside, useEventListener } from "@vueuse/core";
import { computed, ref, nextTick, onMounted } from "vue";
import { FolderPlus, MessageSquarePlus, UsersRound, Link2, Check, X, ArrowLeft, ArrowDownUp, Pin, PinOff, ScanSearch, Ellipsis, Palette, Images } from "lucide-vue-next";
import { useNodeStore } from "@/stores/node";
import { useContextMenuStore } from "@/stores/contexMenu";
import {
  getChatMenuItems,
  type ChatMenuContext,
} from "@/config/contextMenu/ChatContext";
import { CREATE_NAVIGATION_NODE } from "@/config/hotkeys";
import { chatLink } from "@/utils/chatLinks";
import GroupChatDialog from "./GroupChatDialog.vue";
import NodeItem, { type NodeContextMenuPayload } from "./NodeItem.vue";
import {extensions,enabled,activeLayout} from "@/services/plugins/catalog";
import { pluginState, chooseView } from "@/services/plugins/packs";
import { workspaceNavigation } from "../layout/workspaceNavigation";
import { useModalStore } from "@/stores/appModal";
import { sortOptions, useChatNavigation } from "./useChatNavigation";
const props = defineProps<{ query?: string; searchFocused?: boolean }>();
const emit = defineEmits<{ searchSelected: [] }>();
const nodeStore = useNodeStore();
const { opensSeparately, folderId, currentFolder, folderPath, ancestors, order, sort,
  pinned, togglePin, pinnedChats, recentChats } = useChatNavigation();

const searchTerms = computed(() => (props.query ?? "").trim().toLocaleLowerCase().split(/\s+/).filter(Boolean));
const searching = computed(() => searchTerms.value.length > 0);
const showingRecent = computed(() => !searching.value && props.searchFocused && recentChats.value.length > 0);
const searchResults = computed(() => sort(nodeStore.nodes.filter(node =>
  node.type === "chat" && searchTerms.value.every(word =>
    [node, ...ancestors(node.parentId)].some(entry => entry.label.toLocaleLowerCase().includes(word))),
)));
const visibleRoots = computed(() => sort(currentFolder.value
  ? nodeStore.getChildren(currentFolder.value.id)
  : nodeStore.rootNodes));

function openSearchResult(id: string) {
  emit("searchSelected");
  void nodeStore.selectChat(id);
}
function openFirstResult() {
  const match = searching.value ? searchResults.value[0] : showingRecent.value ? recentChats.value[0] : undefined;
  if (match) openSearchResult(match.id);
}
defineExpose({ openFirstResult });

function changeFolder(id?: string) {
  cancelCreate();
  folderId.value = id;
  filter.value = "all";
}

const actionsOpen = ref(false);
const actionsArea = ref<HTMLElement>();
const actionsTrigger = ref<HTMLButtonElement>();
onClickOutside(actionsArea, () => { actionsOpen.value = false; });

function closeActions() {
  actionsOpen.value = false;
  actionsTrigger.value?.focus();
}
const filter = ref<"all" | "recent" | "unread">("all");
const unreadChats = computed(() => sort(nodeStore.nodes.filter(node =>
  node.type === "chat" && nodeStore.unreadCount(node.id) > 0)));
const unreadTotal = computed(() => unreadChats.value.reduce((sum, chat) => sum + nodeStore.unreadCount(chat.id), 0));

function runAction(action: () => void) {
  actionsOpen.value = false;
  action();
}

const contextMenu = useContextMenuStore();

const creatingRootType = ref<"folder" | "chat" | null>(null);
const creatingParentId = ref<string | undefined>(undefined);
const rootLabel = ref("");
const rootInputRef = ref<HTMLInputElement | null>(null);
const isRootDragOver = ref(false);
const groupOpen = ref(false);

async function onGroupCreated(id: string) {
  groupOpen.value = false;
  await nodeStore.fetchNodes();
  await nodeStore.selectChat(id);
}


const modal = useModalStore();
// Состояние загрузки для скелетона
const isLoading = ref(true);

onMounted(async () => {
  isLoading.value = true;
  try {
    await nodeStore.fetchNodes();
  } finally {
    isLoading.value = false;
  }
});

const startCreate = async (
  type: "folder" | "chat",
  parentId?: string,
  parentCollapsed = false,
) => {
  creatingRootType.value = type;
  creatingParentId.value = parentId;
  rootLabel.value = "";

  // Раскрываем папку, чтобы новый элемент был виден
  if (parentId) {
    if (opensSeparately(parentId)) folderId.value = parentId;
    else if (parentCollapsed) await nodeStore.toggleFolder(parentId);
  }

  await nextTick();
  rootInputRef.value?.focus();
};

useEventListener(window, CREATE_NAVIGATION_NODE, (event: Event) => {
  const type = (event as CustomEvent<unknown>).detail;
  if (type !== "chat" && type !== "folder") return;
  actionsOpen.value = false;
  void startCreate(type, currentFolder.value?.id);
});

const cancelCreate = () => {
  creatingRootType.value = null;
  creatingParentId.value = undefined;
};

const confirmRootCreate = async () => {
  const labelToCreate = rootLabel.value.trim();
  const typeToCreate = creatingRootType.value;
  const parentId = creatingParentId.value;

  if (!typeToCreate || !labelToCreate) {
    cancelCreate();
    return;
  }

  cancelCreate();
  rootLabel.value = "";

  await nodeStore.createNode({
    label: labelToCreate,
    type: typeToCreate,
    parentId,
  });
};

const onDropToRoot = async (e: DragEvent) => {
  isRootDragOver.value = false;
  const draggedId =
    nodeStore.draggedNodeId || e.dataTransfer?.getData("text/plain");
  if (!draggedId) return;

  await nodeStore.moveNode(draggedId, currentFolder.value?.id);
  nodeStore.draggedNodeId = null;
};

// Контекстное меню: правый клик по узлу
const onNodeContextMenu = (p: NodeContextMenuPayload) => {
  const context: ChatMenuContext = p.type === "folder" ? "folder" : "node";

  const items = getChatMenuItems(
    {
      onCreateChat: () => startCreate("chat", p.node.id, p.isCollapsed),
      onCreateFolder: () => startCreate("folder", p.node.id, p.isCollapsed),
      onEditNode: () => {
        // TODO: переименование
       modal.open("editNode", p.node)
      },
      onDeleteNode: () => nodeStore.deleteNode(p.node.id),
    },
    context,
  );

  items.unshift({
    id: "mark-color",
    label: "Цвет метки",
    icon: Palette,
    action: () => modal.open("editNode", { ...p.node, markColorOnly: true }),
  });

  if (p.node.type === "chat") {
    const isPinned = pinned.value.includes(p.node.id);
    items.unshift({
      id: "pin-chat",
      label: isPinned ? "Открепить чат" : "Закрепить чат",
      icon: isPinned ? PinOff : Pin,
      action: () => togglePin(p.node.id),
    });
    items.push({
      id: "copy-chat-link",
      label: "Копировать ссылку на чат",
      icon: Link2,
      action: () => navigator.clipboard.writeText(chatLink(p.node.id)),
    });
  }

  if (context === "node") {
    for (const pack of extensions.value.filter(pack => pack.source && !pack.view && enabled(pack))) {
      items.unshift({id: pack.id, label: pack.name, action: () => { chooseView(p.node.id, pack.id); void nodeStore.selectChat(p.node.id) }});
    }
    if (extensions.value.some(pack => pack.source && !pack.view && pack.id === pluginState.value.views[p.node.id])) items.unshift({id:"standardChat",label:"Открыть переписку",action:()=>{chooseView(p.node.id,""); void nodeStore.selectChat(p.node.id)}});
  }
  if (context === "node" && activeLayout.value) {
    const open = (action: "code" | "messages" | "workspace") => {
      chooseView(p.node.id, "");
      void nodeStore.selectChat(p.node.id);
      workspaceNavigation.value = { chatId: p.node.id, action };
    };
    const source = p.node.metaDate.chat?.workspace?.source;
    const type = p.node.metaDate.chat?.chatType;
    items.unshift({ id: "workspaceCode", label: "Редактировать в конструкторе", action: () => open("code") });
    if (type === "constructor" || type === "design") {
      items.splice(1, 0,
        { id: "workspaceOpen", label: "Пространство", action: () => open("workspace") },
        { id: "workspaceMessages", label: "Сообщения", action: () => open("messages") },
      );
    }
    if (source) items.splice(1, 0, {
      id: "workspaceDownload",
      label: "Скачать .ts",
      action: () => {
        const url = URL.createObjectURL(new Blob([source], { type: "text/plain;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = "snapi-interface.ts";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
    });
  }
  contextMenu.openAtPoint(p.x, p.y, items);
};

// Контекстное меню: правый клик по свободному месту
const onRootContextMenu = (e: MouseEvent) => {
  const items = getChatMenuItems(
    {
      onCreateChat: () => startCreate("chat", currentFolder.value?.id),
      onCreateFolder: () => startCreate("folder", currentFolder.value?.id),
      onEditNode: () => {},
      onDeleteNode: () => {},
    },
    "root",
  );

  contextMenu.openAtPoint(e.clientX, e.clientY, items);
};
</script>

<template>
  <!-- Обработчик на внешнем контейнере: покрывает всю область списка -->
  <div
    data-chat-navigation
    class="flex flex-col flex-1 min-h-0"
    @contextmenu.prevent="onRootContextMenu"
  >
    <div ref="actionsArea" class="relative z-20" @keydown.esc.stop="closeActions">
    <div
      class="flex items-center justify-between px-3 py-1.5 text-xs text-white/50"
    >
      <span class="font-medium uppercase tracking-wider text-[11px]">
        Навигация
      </span>
      <button ref="actionsTrigger" type="button" class="navigation-trigger grid size-8 place-items-center rounded-lg"
        aria-label="Действия навигации" :aria-expanded="actionsOpen" aria-controls="chat-navigation-actions"
        @click="actionsOpen = !actionsOpen">
        <Ellipsis class="size-5" aria-hidden="true" />
      </button>
    </div>

    <Transition name="navigation-actions">
      <section v-if="actionsOpen" id="chat-navigation-actions" aria-label="Действия навигации"
        class="navigation-actions liquid-glass">
        <button type="button" class="navigation-search" @click="runAction(() => modal.open('global-search'))">
          <ScanSearch :size="17" aria-hidden="true" />Глобальный поиск
        </button>
        <RouterLink :to="{ name: 'gallery' }" class="navigation-gallery" @click="actionsOpen = false">
          <Images :size="17" aria-hidden="true" />Галерея
        </RouterLink>
        <div class="navigation-create">
          <button type="button" @click="runAction(() => currentFolder ? void startCreate('chat', currentFolder.id) : void nodeStore.selectChat(''))"><MessageSquarePlus :size="17" aria-hidden="true" />Новый чат</button>
          <button type="button" @click="runAction(() => { groupOpen = true })"><UsersRound :size="17" aria-hidden="true" />Группа</button>
          <button type="button" @click="runAction(() => void startCreate('folder', currentFolder?.id))"><FolderPlus :size="17" aria-hidden="true" />Папка</button>
        </div>
        <div class="navigation-sort" role="group" aria-labelledby="chat-navigation-sort-label">
          <div id="chat-navigation-sort-label" class="navigation-sort-label"><ArrowDownUp :size="15" aria-hidden="true" />Сортировка</div>
          <button v-for="option in sortOptions" :key="option.id" type="button"
            :aria-pressed="order === option.id" @click="order = option.id">
            {{ option.id === "default" ? "Как в списке" : option.label }}
          </button>
        </div>
      </section>
    </Transition>
    </div>

    <div v-if="!searching && !showingRecent && !currentFolder" class="navigation-filters mx-2 mb-1 flex flex-wrap gap-1">
      <button type="button" :aria-pressed="filter === 'all'" @click="filter = 'all'">Все</button>
      <button type="button" :aria-pressed="filter === 'recent'" @click="filter = 'recent'">Недавние</button>
      <button type="button" :aria-pressed="filter === 'unread'" @click="filter = 'unread'">
        Непрочитанные <span v-if="unreadTotal">{{ unreadTotal > 999 ? "999+" : unreadTotal }}</span>
      </button>
    </div>

    <Teleport to="body">
      <GroupChatDialog v-if="groupOpen" @close="groupOpen = false" @created="onGroupCreated" />
    </Teleport>

    <!-- Форма создания элемента (в корне или внутри выбранной папки) -->
    <form
      v-if="creatingRootType"
      class="mx-2 mb-2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 border border-sky-400/40"
      @submit.prevent="confirmRootCreate"
      @click.stop
      @mousedown.stop
      @contextmenu.stop
    >
      <input
        ref="rootInputRef"
        v-model="rootLabel"
        type="text"
        :placeholder="
          creatingRootType === 'folder'
            ? 'Название папки...'
            : 'Название чата...'
        "
        class="w-full bg-transparent text-xs text-white focus:outline-none"
        @keydown.esc="cancelCreate"
      />
      <button
        type="submit"
        title="Создать"
        class="p-1 rounded text-sky-400 hover:text-sky-300 hover:bg-sky-400/10 transition"
        @mousedown.prevent
      >
        <Check class="w-4 h-4" />
      </button>
      <button
        type="button"
        title="Отмена"
        class="p-1 rounded text-white/40 hover:text-white hover:bg-white/10 transition"
        @click.stop="cancelCreate"
      >
        <X class="w-4 h-4" />
      </button>
    </form>

    <nav v-if="currentFolder && !searching && !showingRecent" aria-label="Путь к папке"
      class="mx-2 mb-1 flex min-w-0 items-center gap-1 rounded-lg bg-white/5 px-1 text-xs text-on-surface">
      <button type="button" class="shrink-0 rounded p-2 hover:bg-white/10" aria-label="Назад"
        @click="changeFolder(currentFolder?.parentId)"><ArrowLeft class="size-4" /></button>
      <button type="button" class="shrink-0 rounded p-1 hover:bg-white/10" @click="changeFolder()">Все</button>
      <template v-for="folder in folderPath" :key="folder.id">
        <span aria-hidden="true">/</span>
        <span v-if="folder.id === currentFolder.id" class="truncate" aria-current="location" :title="folder.label">{{ folder.label }}</span>
        <button v-else type="button" class="truncate rounded p-1 hover:bg-white/10"
          :title="folder.label" @click="changeFolder(folder.id)">{{ folder.label }}</button>
      </template>
    </nav>

    <!-- Список узлов -->
    <div
      class="flex-1 min-h-0 flex flex-col overflow-y-auto px-2 py-1 custom-scrollbar transition-colors rounded-lg"
      :class="{ 'bg-sky-500/5 ring-1 ring-sky-400/30': isRootDragOver }"
      @dragover.prevent="isRootDragOver = true"
      @dragleave="isRootDragOver = false"
      :data-drag-root="currentFolder?.id ?? ''"
      @drop="onDropToRoot"
    >
      <div v-if="nodeStore.draggedNodeId" class="sticky top-0 z-10 mb-2 rounded-lg border border-dashed border-(--menu-border) bg-(--menu-bg) p-2 text-center text-xs text-on-surface md:hidden">
        {{ currentFolder ? "Перенести в эту папку" : "Перенести на верхний уровень" }}
      </div>
      <!-- Скелетная загрузка -->
      <template v-if="isLoading">
        <div class="space-y-1.5 px-1 animate-pulse mt-2">
          <div
            v-for="i in 5"
            :key="i"
            class="flex items-center gap-2.5 px-2 py-1.5"
          >
            <div class="w-4 h-4 rounded-[4px] bg-white/10 shrink-0"></div>
            <div
              class="h-3 rounded-[4px] bg-white/10"
              :class="i % 2 === 0 ? 'w-24' : 'w-32'"
            ></div>
          </div>
        </div>
      </template>

      <template v-else-if="searching || showingRecent">
        <p v-if="showingRecent" class="px-2 py-1 text-xs text-on-surface-variant">Недавние</p>
        <p v-if="searching && !searchResults.length" role="status" class="px-3 py-4 text-center text-xs text-on-surface-variant">
          Чаты не найдены
        </p>
        <button v-for="chat in searching ? searchResults : recentChats" :key="chat.id" type="button"
          class="flex w-full flex-col rounded-lg px-2 py-1.5 text-left hover:bg-white/10"
          @mousedown.prevent @click="openSearchResult(chat.id)">
          <span class="w-full truncate text-sm text-on-surface">{{ chat.label }}</span>
          <span v-if="chat.parentId" class="w-full truncate text-xs text-on-surface-variant">
            {{ ancestors(chat.parentId).map(folder => folder.label).join(" / ") }}
          </span>
        </button>
      </template>
      <template v-else-if="!currentFolder && filter !== 'all'">
        <NodeItem v-for="node in filter === 'recent' ? recentChats : unreadChats" :key="node.id" :node="node"
          @contextmenu="onNodeContextMenu" />
        <p v-if="filter === 'recent' ? !recentChats.length : !unreadChats.length"
          class="px-3 py-4 text-center text-xs text-on-surface-variant">
          {{ filter === "recent" ? "Недавних чатов пока нет" : "Все чаты прочитаны" }}
        </p>
      </template>
      <template v-else>
        <section v-if="pinnedChats.length && !currentFolder" class="mb-2 border-b border-white/10 pb-2">
          <h2 class="flex items-center gap-1 px-2 py-1 text-xs text-on-surface-variant"><Pin class="size-3" /> Закреплённые</h2>
          <NodeItem v-for="node in pinnedChats" :key="node.id" :node="node" @contextmenu="onNodeContextMenu" />
        </section>
        <p v-if="currentFolder && !visibleRoots.length" class="px-3 py-4 text-center text-xs text-on-surface-variant">Папка пуста</p>
        <TransitionGroup
          name="tree-list"
          tag="div"
          class="space-y-1 flex-1 min-h-24"
        >
          <NodeItem
            v-for="node in visibleRoots"
            :key="node.id"
            :node="node"
            :sort-nodes="sort"
            :open-folder="changeFolder"
            :opens-separately="opensSeparately"
            @contextmenu="onNodeContextMenu"
          />
        </TransitionGroup>
      </template>
    </div>
  </div>
</template>

<style scoped>
.navigation-trigger:hover, .navigation-trigger[aria-expanded="true"] {
  color: var(--color-on-surface);
  background: var(--menu-hover);
}
.navigation-actions {
  position: absolute;
  inset-block-start: calc(100% + .25rem);
  inset-inline: .5rem;
  display: grid;
  gap: .45rem;
  padding: .5rem;
  min-inline-size: 0;
  overflow: clip;
  border: var(--liquid-glass-border);
  border-radius: 1.15rem;
  background: var(--liquid-glass-bg), color-mix(in srgb, var(--color-surface-container) 78%, transparent);
  backdrop-filter: var(--liquid-glass-blur);
  box-shadow: var(--liquid-glass-shadow);
  transform-origin: top right;
}
.navigation-actions button, .navigation-gallery {
  display: flex;
  align-items: center;
  gap: .4rem;
  min-height: 2rem;
  padding: .36rem .45rem;
  border-radius: .6rem;
  text-align: start;
  font-size: .75rem;
}
.navigation-gallery:hover, .navigation-actions button:hover, .navigation-filters button:hover { background: var(--menu-hover); }
.navigation-actions button:focus-visible, .navigation-trigger:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}
.navigation-search { background: color-mix(in srgb, var(--color-accent) 15%, transparent); }
.navigation-search svg, .navigation-sort button[aria-pressed="true"] svg { color: var(--color-accent); }
.navigation-create { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .25rem; }
.navigation-create button { flex-direction: column; justify-content: center; text-align: center; }
.navigation-sort { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .15rem; padding-top: .25rem; border-top: 1px solid var(--menu-border); }
.navigation-sort-label {
  grid-column: 1 / -1;
  display: flex;
  gap: .35rem;
  align-items: center;
  padding: .25rem .45rem;
  font-size: .7rem;
  color: var(--color-on-surface-variant);
}
.navigation-sort button { min-width: 0; justify-content: center; padding-inline: .2rem; text-align: center; font-size: .69rem; }
.navigation-sort button[aria-pressed="true"] { background: color-mix(in srgb, var(--color-accent) 22%, transparent); }
.navigation-filters button {
  padding: .25rem .4rem;
  border-radius: .45rem;
  font-size: .69rem;
  color: var(--color-on-surface-variant);
}
.navigation-filters button[aria-pressed="true"] {
  background: var(--menu-hover);
  color: var(--color-on-surface);
}
.navigation-filters span {
  color: var(--color-accent);
  font-variant-numeric: tabular-nums;
}
.navigation-actions-enter-active, .navigation-actions-leave-active {
  transition: opacity 200ms ease, transform 320ms cubic-bezier(.22,1,.36,1);
}
.navigation-actions-enter-from, .navigation-actions-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(.98);
}
@media (prefers-reduced-motion: reduce) {
  .navigation-actions-enter-active, .navigation-actions-leave-active { transition: none; }
}

.tree-list-move,
.tree-list-enter-active,
.tree-list-leave-active {
  transition: all 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.tree-list-enter-from,
.tree-list-leave-to {
  opacity: 0;
  transform: translateX(-10px);
}
</style>