<!-- src/components/ChatHome/message/RoomMessage.vue -->
<script setup lang="ts">
import { computed } from "vue";
import type { Message, BlockHighlight, ImageContent } from "@/types/message";
import { useMessagesStore } from "@/stores/messages";
import { useSettingsStore } from "@/stores/settings";
import { useChatSettingsStore } from "@/stores/chatSettings";
import { blockConfig } from "@/config/messageBlocks";
import { markColors, useMessageMarks } from "@/stores/messageMarks";
import ImageBlock from "./blocks/ImageBlock.vue";

const props = defineProps<{
  message: Message;
  selected?: boolean;
}>();

const emit = defineEmits<{
  (e: "searchMark", query: string): void;
  (e: "contextmenu", event: MouseEvent, message: Message): void;
}>();

function onContextMenu(event: MouseEvent) {
  emit("contextmenu", event, props.message);
}

const blocks = computed(() => {
  const entries = props.message.content.map((block, index) => ({ block, index }));
  const images = entries.flatMap(({ block, index }) =>
    block.type === "image" ? [{ block: block as ImageContent, index }] : [],
  );

  const firstImageIndex = images.length >= 3 ? images[0]?.index : undefined;
  return entries.flatMap<(typeof entries)[number] & { gallery?: typeof images }>(({ block, index }) => {
    if (index === firstImageIndex) return [{ block, index, gallery: images }];
    return firstImageIndex !== undefined && block.type === "image" ? [] : [{ block, index }];
  });
});

const messagesStore = useMessagesStore();

function editTextHandler(block: Message["content"][number], index: number) {
  if (!props.message.isOwn || props.message.transient || (block.type !== "file" && block.type !== "code")) {
    return undefined;
  }
  const { id } = props.message;
  return (text: string) => messagesStore.editTextBlock(id, index, block, text);
}

const marks = useMessageMarks();
const mark = computed(() => marks.entries[props.message.id]);
const settings = useChatSettingsStore();
const appearance = useSettingsStore();
const visibleTags = computed(() => appearance.values.show_message_tags === false ? [] : [...new Set([...(mark.value?.tags ?? []), ...(mark.value?.inlineTags ?? [])])]);
const side = computed(() => appearance.getSide(props.message.isOwn));

const colorClasses = computed(() => {
  if (settings.colorBySender) {
    return "bg-(--msg-bg-own) text-(--msg-text-own)";
  }
  return props.message.isOwn
    ? "bg-(--msg-bg-own) text-(--msg-text-own)"
    : "bg-(--msg-bg-other) text-(--msg-text-other)";
});

const getBlockConfig = (type: string) =>
  blockConfig[type as keyof typeof blockConfig] || blockConfig.text;

const highlightMap: Record<BlockHighlight, string> = {
  none: "",
  blue: "bg-sky-500/15 border-l-2 border-sky-400",
  emerald: "bg-emerald-500/15 border-l-2 border-emerald-400",
  amber: "bg-amber-500/15 border-l-2 border-amber-400",
  rose: "bg-rose-500/15 border-l-2 border-rose-400",
  violet: "bg-violet-500/15 border-l-2 border-violet-400",
  slate: "bg-slate-500/20 border-l-2 border-slate-400",
};
</script>

<template>
  <article
    :style="{ borderInlineStart: mark?.color ? '4px solid ' + markColors[mark.color].value : undefined, outline: selected ? '2px solid var(--color-primary)' : undefined }"
    :id="`msg-${message.id}`"
    @contextmenu.prevent="onContextMenu"
    class="message-bubble flex w-fit max-w-(--msg-max-width) flex-col overflow-hidden rounded-(--msg-radius-base) text-(length:--msg-font-size) leading-(--msg-line-height) [border:var(--msg-border)] [box-shadow:var(--msg-shadow)] backdrop-blur-(--msg-blur) cursor-pointer"
    :class="[
      side === 'right'
        ? 'self-end rounded-br-(--msg-radius-corner)'
        : 'self-start rounded-bl-(--msg-radius-corner)',
      colorClasses,
    ]"
  >
    <template v-for="entry in blocks" :key="entry.index">
      <div v-if="entry.gallery" class="message-gallery" role="group" aria-label="Галерея изображений">
        <ImageBlock
          v-for="image in entry.gallery"
          :key="image.index"
          :block="image.block"
          thumbnail
        />
      </div>
      <div
        v-else
        class="flex flex-col"
        :class="[
          getBlockConfig(entry.block.type).marginBottom,
          getBlockConfig(entry.block.type).containerClass,
          entry.block.highlight ? highlightMap[entry.block.highlight] : '',
        ]"
      >
        <component
          :is="getBlockConfig(entry.block.type).component"
          v-if="getBlockConfig(entry.block.type).component"
          :block="entry.block"
          v-bind="entry.block.type === 'file' || entry.block.type === 'code' ? { onSaveText: editTextHandler(entry.block, entry.index) } : entry.block.type === 'checklist' && !message.transient ? { messageId: message.id, chatId: message.chatId } : {}"
        />
      </div>
    </template>
    <div v-if="mark?.favorite || visibleTags.length" class="mark-strip">
      <button v-if="mark?.favorite" class="favorite-mark" title="Открыть избранное" type="button" aria-label="Избранное в этом чате" @click.stop="emit('searchMark', '★')">★</button>
      <button v-for="tag in visibleTags" :key="tag" type="button" class="message-tag" @click.stop="emit('searchMark', '#' + tag)">#{{ tag }}</button>
    </div>
  </article>
</template>

<style scoped>
.mark-strip { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem; padding: 0 .7rem .4rem; }
.message-tag, .favorite-mark { border-radius: .45rem; padding: .12rem .45rem; font-size: .73rem; line-height: 1.4; background: color-mix(in srgb, currentColor 8%, transparent); }
.favorite-mark { color: var(--color-primary); margin-inline-start: auto; order: 1; }
.message-tag:hover, .favorite-mark:hover { background: color-mix(in srgb, currentColor 16%, transparent); }
.message-gallery {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px;
  width: min(76vw, 480px);
  max-width: 100%;
}

[data-scrolling] .message-bubble {
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
</style>