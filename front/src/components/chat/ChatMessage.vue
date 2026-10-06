<script lang="ts" setup>
import ColorPalette from '@/components/chat/ColorPalette.vue'
import FileAttachment from '@/components/chat/files/FileAttachment.vue'
import ImagePreviewModal from '@/components/chat/modal/ImagePreviewModal.vue'
import ContextMenu from '@/components/UI/ContextMenu.vue'
import { extractColorsFromText, useMessageContent } from '@/composables/useMessageContent'
import { DEFAULT_BUBBLE_CLASS } from '@/config/tagConfig'
import type { Message } from '@/types/message'
import { AlertCircle, CheckSquare, Copy, Lightbulb, List, Reply, Star, StickyNote, Trash2 } from 'lucide-vue-next'
import { computed, ref, toRef } from 'vue'
import AudioPriview from './files/AudioPriview.vue'

const props = defineProps<{ message: Message }>()

const emit = defineEmits<{
  deleteMessage: [id: number]
  toggleLabel: [id: number, labelType: string, action: 'add' | 'remove'] 
}>()

const textRef = toRef(props.message, 'text')
const { detectedTags, priorityTag, detectedColors, cleanText } = useMessageContent(textRef)

const bubbleClass = computed(
  () => priorityTag.value?.bubbleClass ?? DEFAULT_BUBBLE_CLASS,
)

const cleanTextFromColors = (text: string): string => {
  if (!text) return ''
  return text.replace(/#[0-9A-Fa-f]{6}\b/g, '').trim()
}


const getBlockColors = (block: {
  type: string
  textContent?: string
  content?: string
}): string[] => {
  if (block.type === 'code' && block.textContent) {
    return extractColorsFromText(block.textContent)
  }
  return []
}

const isMultiBlock = computed(
  () => Array.isArray(props.message.blocks) && props.message.blocks.length > 0,
)

const isLegacyImage = computed(
  () => !isMultiBlock.value && props.message.fileType === 'image' && !!props.message.fileUrl,
)

const isPreviewOpen = ref(false)

const previewImages = computed(() => {
  const images: Array<{ url: string; name: string; meta?: string }> = []

  if (isMultiBlock.value && props.message.blocks) {
    props.message.blocks.forEach((block) => {
      if (block.type === 'image' && block.fileUrl) {
        images.push({
          url: block.fileUrl,
          name: block.fileName ?? 'image',
          meta: block.fileSize,
        })
      }
    })
  } else if (isLegacyImage.value) {
    images.push({
      url: props.message.fileUrl as string,
      name: props.message.fileName ?? 'image',
      meta: props.message.fileSize,
    })
  }

  return images
})

const openImagePreview = () => {
  if (previewImages.value.length > 0) {
    isPreviewOpen.value = true
  }
}

const formatTime = (date: Date) => {
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  const days = Math.floor(diff / 86400000)
  if (days === 0) return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
  if (days === 1) return 'Вчера'
  if (days < 7)
    return date.toLocaleDateString('ru-RU', {
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short'})
}

const copyToClipboard = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text)
  } catch (e) {
    console.error(e)
  }
}


const contextMenu = ref({ visible: false, x: 0, y: 0 })

const handleContextMenu = (e: MouseEvent) => {
  e.preventDefault()
  contextMenu.value = { visible: true, x: e.clientX, y: e.clientY }
}

const closeContextMenu = () => {
  contextMenu.value.visible = false
}


const menuItems = computed(() => {
  const labels = props.message.labels || []
  const isFavorite = labels.includes('favorite')
  const isIdea = labels.includes('idea')
  const isImportant = labels.includes('important')

  return [
    {
      label: isFavorite ? 'Убрать из избранного' : 'В избранное',
      icon: Star,
      onClick: () => {
        emit('toggleLabel', props.message.id, 'favorite', isFavorite ? 'remove' : 'add')
        closeContextMenu()
      },
    },
    {
      label: isIdea ? 'Убрать из идей' : 'Отметить как идею',
      icon: Lightbulb,
      onClick: () => {
        emit('toggleLabel', props.message.id, 'idea', isIdea ? 'remove' : 'add')
        closeContextMenu()
      },
    },
    {
      label: isImportant ? 'Снять важность' : 'Пометить как важное',
      icon: AlertCircle,
      onClick: () => {
        emit('toggleLabel', props.message.id, 'important', isImportant ? 'remove' : 'add')
        closeContextMenu()
      },
    },
    {
      label: 'Копировать',
      icon: Copy,
      onClick: () => {
        const text = cleanText.value || ''
        if (text) copyToClipboard(text)
        closeContextMenu()
      },
    },
    {
      label: 'Ответить',
      icon: Reply,
      onClick: () => {
        console.log('Reply to:', props.message.id)
        closeContextMenu()
      },
    },
    {
      label: 'Удалить',
      icon: Trash2,
      danger: true,
      onClick: () => {
        emit('deleteMessage', props.message.id)
        closeContextMenu()
      },
    },
  ]
})
</script>

<template>
  <div 
    :data-message-id="message.id"
    class="flex justify-start px-20 group transition-colors duration-500" 
    @contextmenu.prevent="handleContextMenu"
  >
    
    <div
      v-if="isMultiBlock"
      :key="'blocks-' + message.id"
      class="message-bubble relative max-w-[85%] transition-all duration-300"
    >
      <div 
        class="message-border transition-all duration-300" 
        :class="{
          'border-2 border-red-400  shadow-[0_0_15px_rgba(234,179,8,0.15)]': message.labels?.includes('important')
        }"
      >
        <div class="message-content">
          <div class="flex flex-col gap-3">
            <template v-for="block in message.blocks" :key="block.id">
              
              <template v-if="block.type === 'text'">
                <p
                  v-if="cleanTextFromColors(block.content)"
                  class="message-text whitespace-pre-wrap break-words border border-white/1 rounded-lg px-5 py-3 "
                >
                  {{ cleanTextFromColors(block.content) }}
                </p>
                <ColorPalette
                  v-if="extractColorsFromText(block.content || '').length > 0"
                  :colors="extractColorsFromText(block.content || '')"
                  @copy="copyToClipboard"
                />
              </template>

              
              <AudioPriview
                v-else-if="block.type === 'audio'"
                :file-url="block.fileUrl"
                :file-name="block.fileName"
                :file-size="block.fileSize"
              />

              <!-- 3. ФАЙЛ / КОД -->
              <FileAttachment
                v-else-if="block.type === 'code' || block.type === 'file'"
                :class="
                  block.type === 'file'
                    ? ''
                    : 'border border-white/5 rounded-lg rounded-bl-none bg-white/2'
                "
                :file-name="block.fileName"
                :file-type="block.type === 'file' ? block.fileKind : 'other'"
                :file-size="block.fileSize"
                :file-url="block.fileUrl"
                :text-content="block.type === 'code' ? block.textContent : undefined"
                :file-colors="getBlockColors(block)"
                @open="openImagePreview"
              />

              <!-- 4. ИЗОБРАЖЕНИЕ -->
              <img
                v-else-if="block.type === 'image'"
                :src="block.fileUrl"
                :alt="block.fileName ?? 'image'"
                class="max-h-80 rounded-lg cursor-pointer hover:opacity-90 transition-opacity object-cover rounded-bl-none"
                @click="openImagePreview"
              />

              <!-- 5. ЦИТАТА -->
              <div
                v-else-if="block.type === 'quote'"
                class="flex gap-2 items-start bg-white/5 border border-white/10 rounded-xl px-4 py-3"
              >
                <span class="text-slate-500 text-lg leading-none">&ldquo;</span>
                <p class="text-sm text-slate-300">{{ block.content }}</p>
              </div>

              <!-- 6. ССЫЛКА -->
              <a
                v-else-if="block.type === 'link'"
                :href="block.url"
                target="_blank"
                rel="noopener"
                class="flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-sky-400 hover:bg-white/10 transition-colors"
              >
                {{ block.title ?? block.url }}
              </a>

              <!-- 7. ЗАМЕТКА -->
              <div
                v-else-if="block.type === 'note'"
                class="flex flex-col gap-1.5 px-2   py-3 relative overflow-hidden  "
              >
                <div class="absolute left-0 top-0 bottom-0 w-0.8 bg-sky-500/60 rounded-2xl h-6"></div>
                <div class="flex items-center gap-2 text-sky-400/90 mb-1 ml-1">
                  <StickyNote class="w-3 h-3" />
                  <span class="text-xs font-bold uppercase tracking-wider">Заметка</span>
                </div>
                <p class="text-sm text-sky-50/90 whitespace-pre-wrap break-words ml-1 leading-relaxed">
                  {{ block.content }}
                </p>
              </div>

              <!-- 8. СПИСОК -->
              <div
                v-else-if="block.type === 'list'"
                class="flex flex-col gap-2  px-4 py-3 relative overflow-hidden  border-2 border-indigo-500/20 "
              >
                <div class="absolute left-0 top-0 bottom-0 w-0.8 bg-indigo-500/60 rounded-2xl h-4"></div>
                <div class="flex items-center gap-2 text-indigo-400/90 mb-1 ml-1">
                  <List class="w-3 h-3" />
                  <span class="text-xs font-bold uppercase tracking-wider">Список</span>
                </div>
                <ul class="text-sm text-indigo-50/90 ml-2 list-inside list-disc space-y-1">
                  <li 
                    v-for="(item, i) in block.content?.split('\n').filter(Boolean)" 
                    :key="i" 
                    class="leading-relaxed"
                  >
                    {{ item.replace(/^[-*•]\s*/, '') }}
                  </li>
                </ul>
              </div>

              <!-- 9. ЗАДАЧИ (TODO) -->
              <div
                v-else-if="block.type === 'todo'"
                class="flex flex-col gap-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-3 relative overflow-hidden shadow-lg shadow-emerald-500/5"
              >
                <div class="absolute left-0 top-0 bottom-0 w-1 bg-emerald-500/60"></div>
                <div class="flex items-center gap-2 text-emerald-400/90 mb-1 ml-1">
                  <CheckSquare class="w-4 h-4" />
                  <span class="text-xs font-bold uppercase tracking-wider">Задачи</span>
                </div>
                <div class="flex flex-col gap-1.5 ml-1">
                  <label 
                    v-for="(item, i) in block.content?.split('\n').filter(Boolean)" 
                    :key="i" 
                    class="flex items-start gap-2.5 cursor-pointer group"
                  >
                    <input 
                      type="checkbox" 
                      class="mt-1 w-4 h-4 rounded bg-white/10 border-white/20 text-emerald-500 focus:ring-emerald-500/30 cursor-pointer" 
                    />
                    <span class="text-sm text-emerald-50/90 leading-relaxed group-hover:text-white transition-colors">
                      {{ item.replace(/^[-*•]\s*/, '') }}
                    </span>
                  </label>
                </div>
              </div>
              
            </template>
          </div>

          <div class="message-time">
            <!-- ✅ Мини-индикаторы ярлыков -->
            <!-- <div v-if="message.labels?.length" class="flex items-center gap-1.5 mr-1.5 opacity-80">
              <Star v-if="message.labels.includes('favorite')" class="w-3 h-3 text-yellow-400 fill-yellow-400" />
              <Lightbulb v-if="message.labels.includes('idea')" class="w-3 h-3 text-amber-400" />
              <AlertCircle v-if="message.labels.includes('important')" class="w-3 h-3 text-red-400" />
            </div> -->
            <span class="time-text">{{ formatTime(message.timestamp) }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- ✅ ПЛОСКОЕ (LEGACY) СООБЩЕНИЕ -->
    <div
      v-else
      :key="'legacy-' + message.id"
      class="message-bubble relative max-w-[85%] transition-all duration-300"
    >
      <div 
        class="message-border transition-all duration-300"
        :class="{'ring-2 ring-yellow-500/50 shadow-[0_0_15px_rgba(234,179,8,0.15)]': message.labels?.includes('important')}"
      >
        <div class="message-content">
          <div class="flex flex-col gap-3">
            <p
              v-if="cleanText"
              class="message-text whitespace-pre-wrap break-words border border-white/1 rounded-lg px-4 py-3"
            >
              {{ cleanText }}
            </p>

            <ColorPalette
              v-if="detectedColors.length > 0"
              :colors="detectedColors"
              @copy="copyToClipboard"
            />

            <img
              v-if="isLegacyImage"
              :src="message.fileUrl"
              :alt="message.fileName ?? 'image'"
              class="max-h-80 rounded-lg cursor-pointer hover:opacity-90 transition-opacity object-cover rounded-bl-none"
              @click="openImagePreview"
            />
          </div>

          <div class="message-time">
            <!-- ✅ Мини-индикаторы ярлыков для Legacy-сообщений -->
            <!-- <div v-if="message.labels?.length" class="flex items-center gap-1.5 mr-1.5 opacity-80">
              <Star v-if="message.labels.includes('favorite')" class="w-3 h-3 text-yellow-400 fill-yellow-400" />
              <Lightbulb v-if="message.labels.includes('idea')" class="w-3 h-3 text-amber-400" />
              <AlertCircle v-if="message.labels.includes('important')" class="w-3 h-3 text-red-400" />
            </div> -->
            <span class="time-text">{{ formatTime(message.timestamp) }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Контекстное меню -->
    <ContextMenu
      :visible="contextMenu.visible"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :items="menuItems"
      @close="closeContextMenu"
    />

    <ImagePreviewModal
      v-if="previewImages.length > 0"
      v-model="isPreviewOpen"
      :images="previewImages"
    />
  </div>
</template>

<style scoped>
.message-bubble {
  position: relative;
  animation: message-appear 0.3s ease-out;
}
@keyframes message-appear {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
.message-border {
  position: relative;
  border-radius: 1.25rem 1.25rem 1.25rem 0.25rem;
  padding: 1px;
  background: var(--message-border-bg);
  box-shadow: var(--message-border-shadow);
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}
.message-border:hover {
  background: var(--message-border-bg-hover);
  box-shadow: var(--message-border-shadow-hover);
  transform: var(--message-hover-transform);
}
.message-bubble.no-hover .message-border:hover {
  background: var(--message-border-bg);
  box-shadow: var(--message-border-shadow);
  transform: none;
}
.message-content {
  position: relative;
  border-radius: 1.2rem 1.2rem 1.2rem 0.2rem;
  background: var(--message-content-bg);
  backdrop-filter: var(--message-blur);
  -webkit-backdrop-filter: var(--message-blur);
}
.message-text {
  color: #d4e4fa;
  font-size: 1rem;
  line-height: 1.6;
  letter-spacing: -0.01em;
}
.message-time {
  margin-top: 0.25rem;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  width: 95%;
  gap: 0.5rem;
  bottom: 4px;
  position: absolute;
}
.time-text {
  font-size: 0.75rem;
  color: var(--message-time-color);
  font-weight: 500;
  letter-spacing: 0.02em;
  transition: color 0.2s ease;
}
.message-border:hover .time-text {
  color: var(--message-time-color-hover);
}

/* Подсветка при переходе из истории */
[data-message-id].highlight-message {
  animation: message-highlight 2s cubic-bezier(0.4, 0, 0.2, 1);
}

@keyframes message-highlight {
  0% {
    background-color: rgba(56, 189, 248, 0.15);
    box-shadow: 0 0 0 4px rgba(56, 189, 248, 0.2);
  }
  50% {
    background-color: rgba(56, 189, 248, 0.08);
  }
  100% {
    background-color: transparent;
    box-shadow: none;
  }
}
</style>