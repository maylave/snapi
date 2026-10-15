<!-- src/components/ChatHome/sidebar/ChatList.vue -->
<script setup lang="ts">
import { ref, nextTick, onMounted } from "vue";
import { FolderPlus, MessageSquarePlus, Check, X } from "lucide-vue-next";
import { useNodeStore } from "@/stores/node";
import NodeItem from "./NodeItem.vue";

const nodeStore = useNodeStore();

const creatingRootType = ref<"folder" | "chat" | null>(null);
const rootLabel = ref("");
const rootInputRef = ref<HTMLInputElement | null>(null);
const isRootDragOver = ref(false);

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

const startRootCreate = async (type: "folder" | "chat") => {
  creatingRootType.value = type;
  rootLabel.value = "";
  await nextTick();
  rootInputRef.value?.focus();
};

const confirmRootCreate = async () => {
  const labelToCreate = rootLabel.value.trim();
  const typeToCreate = creatingRootType.value;

  if (!typeToCreate || !labelToCreate) {
    creatingRootType.value = null;
    return;
  }

  creatingRootType.value = null;
  rootLabel.value = "";

  await nodeStore.createNode({
    label: labelToCreate,
    type: typeToCreate,
    parentId: undefined,
  });
};

const onDropToRoot = async (e: DragEvent) => {
  isRootDragOver.value = false;
  const draggedId =
    nodeStore.draggedNodeId || e.dataTransfer?.getData("text/plain");
  if (!draggedId) return;

  await nodeStore.moveNode(draggedId, undefined);
  nodeStore.draggedNodeId = null;
};
</script>

<template>
  <div class="flex flex-col flex-1 min-h-0">
    <!-- Шапка навигации с кнопками создания в корне -->
    <div
      class="flex items-center justify-between px-3 py-1.5 text-xs text-white/50"
    >
      <span class="font-medium uppercase tracking-wider text-[11px]">
        Навигация
      </span>
      <div class="flex items-center gap-1">
        <button
          type="button"
          title="Новый чат"
          class="p-1 rounded hover:bg-white/10 hover:text-white transition"
          @click="startRootCreate('chat')"
        >
          <MessageSquarePlus class="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Новая папка"
          class="p-1 rounded hover:bg-white/10 hover:text-white transition"
          @click="startRootCreate('folder')"
        >
          <FolderPlus class="w-4 h-4" />
        </button>
      </div>
    </div>

    <!-- Форма создания корневого элемента -->
    <form
      v-if="creatingRootType"
      class="mx-2 mb-2 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 border border-sky-400/40"
      @submit.prevent="confirmRootCreate"
      @click.stop
      @mousedown.stop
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
        @keydown.esc="creatingRootType = null"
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
        @click.stop="creatingRootType = null"
      >
        <X class="w-4 h-4" />
      </button>
    </form>

    <!-- Список узлов со сбросом в корень -->
    <div
      class="flex-1 overflow-y-auto px-2 py-1 space-y-1 custom-scrollbar transition-colors rounded-lg"
      :class="{ 'bg-sky-500/5 ring-1 ring-sky-400/30': isRootDragOver }"
      @dragover.prevent="isRootDragOver = true"
      @dragleave="isRootDragOver = false"
      @drop="onDropToRoot"
    >
      <!-- Скелетная загрузка -->
      <template v-if="isLoading">
        <div class="space-y-1.5 px-1 animate-pulse mt-2">
          <!-- Рендерим 5 фейковых элементов -->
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

      <!-- Реальные данные -->
      <template v-else>
        <TransitionGroup
          name="tree-list"
          tag="div"
          class="space-y-1 min-h-full"
        >
          <NodeItem
            v-for="node in nodeStore.rootNodes"
            :key="node.id"
            :node="node"
          />
        </TransitionGroup>
      </template>
    </div>
  </div>
</template>

<style scoped>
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
