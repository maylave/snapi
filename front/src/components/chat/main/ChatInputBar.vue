<script lang="ts" setup>
import InputLoadFile from '@/components/UI/InputLoadFile.vue'
import { useThemeStore } from '@/stores/theme'
import type { Attachment, AudioAttachment, FileAttachment } from '@/types/attachment'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import PredictiveInput from '../T9/PredictiveInput.vue'
import AttachmentsPreview from './AttachmentsPreview.vue'

// Импортируем наш конвертер кода в файлы
import { useCodeConverter } from '@/composables/useCodeConverter'

const message = defineModel<string>('message', { required: true })

const props = withDefaults(
  defineProps<{
    isRecording: boolean
    disableGlow?: boolean
    disablePulse?: boolean
  }>(),
  { disableGlow: false, disablePulse: false },
)

const emit = defineEmits<{
  send: [attachments: Attachment[]]
  focus: []
  blur: []
  'toggle-voice': []
}>()

const themeStore = useThemeStore()
const { textToFile } = useCodeConverter() // Инициализируем конвертер

const showGlow = computed(() => themeStore.glass && !props.disableGlow)
const showPulse = computed(() => themeStore.glass && !props.disablePulse)

const isFocused = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const imageInput = ref<HTMLInputElement | null>(null)
const textareaRef = ref<HTMLTextAreaElement | null>(null) // Ссылка на textarea

const attachments = ref<Attachment[]>([])

// Авто-ресайз textarea
function autoResize() {
  const el = textareaRef.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 150)}px` // Максимум 150px
}

watch(message, () => nextTick(autoResize))

function fileKey(file: File) {
  return `${file.name}-${file.size}-${file.lastModified}`
}

function addFiles(files: FileList | File[]) {
  const existingKeys = new Set(attachments.value.map((a) => a.id))
  for (const file of Array.from(files)) {
    const key = fileKey(file)
    if (existingKeys.has(key)) continue
    existingKeys.add(key)

    if (file.type.startsWith('audio/')) {
      attachments.value.push({ id: key, kind: 'audio', file, duration: undefined } satisfies AudioAttachment)
    } else {
      attachments.value.push({
        id: key, kind: 'file', file,
        previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
      } satisfies FileAttachment)
    }
  }
}

function removeAttachment(id: string) {
  const idx = attachments.value.findIndex((a) => a.id === id)
  if (idx === -1) return
  const [removed] = attachments.value.splice(idx, 1)
  if (removed && removed.kind === 'file' && removed.previewUrl) URL.revokeObjectURL(removed.previewUrl)
}

function clearAttachments() {
  attachments.value.forEach((a) => { if (a.kind === 'file' && a.previewUrl) URL.revokeObjectURL(a.previewUrl) })
  attachments.value = []
}

const canSend = computed(() => !!message.value.trim() || attachments.value.length > 0)

// ✅ ОБНОВЛЕННАЯ ЛОГИКА ОТПРАВКИ (с конвертацией кода)
function handleSend() {
  if (!canSend.value) return

  const rawText = message.value.trim()
  const currentAttachments = [...attachments.value]
  
  // Проверяем, является ли текст кодом или большим куском текста
  const generatedFile = textToFile(rawText)

  if (generatedFile) {
    // Если распознан код — создаем из него файл-вложение
    const key = fileKey(generatedFile)
    currentAttachments.push({
      id: key,
      kind: 'file',
      file: generatedFile,
      previewUrl: null
    } satisfies FileAttachment)

    // Очищаем текстовое поле, так как текст ушел в файл
    message.value = '' 
  }

  // Передаем итоговый массив вложений (включая сгенерированный файл, если он есть) наверх
  emit('send', currentAttachments)
  
  // Очищаем состояние компонента
  clearAttachments()
  if (!generatedFile) {
    message.value = '' // Очищаем поле, если это был обычный текст
  }

  nextTick(() => { 
    if (textareaRef.value) textareaRef.value.style.height = 'auto' 
  })
}

function onFocus() { isFocused.value = true; emit('focus') }
function onBlur() { isFocused.value = false; emit('blur') }
function triggerFileUpload() { fileInput.value?.click() }
function triggerImageUpload() { imageInput.value?.click() }

function handleFileInputChange(e: Event) {
  const files = (e.target as HTMLInputElement).files
  if (files?.length) addFiles(files)
  ;(e.target as HTMLInputElement).value = ''
}
function handleImageInputChange(e: Event) {
  const files = (e.target as HTMLInputElement).files
  if (files?.length) addFiles(files)
  ;(e.target as HTMLInputElement).value = ''
}

// --- Голосовое сообщение ---
const isRecordingVoice = ref(false)
const recordingSeconds = ref(0)
const mediaRecorder = ref<MediaRecorder | null>(null)
const recordedChunks = ref<Blob[]>([])
const mediaStream = ref<MediaStream | null>(null)
let recordingTimer: ReturnType<typeof setInterval> | null = null

const formattedRecordingTime = computed(() => {
  const m = Math.floor(recordingSeconds.value / 60)
  const s = recordingSeconds.value % 60
  return `${m}:${s.toString().padStart(2, '0')}`
})

function pickAudioMimeType(): string {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/ogg']
  for (const type of candidates) if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) return type
  return ''
}
function stopTimer() { if (recordingTimer) { clearInterval(recordingTimer); recordingTimer = null } }
function stopStreamTracks() { mediaStream.value?.getTracks().forEach(t => t.stop()); mediaStream.value = null }

async function startVoiceRecording() {
  if (isRecordingVoice.value) return
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    mediaStream.value = stream; recordedChunks.value = []
    const mimeType = pickAudioMimeType()
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
    recorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunks.value.push(e.data) }
    recorder.onerror = () => cancelVoiceRecording()
    recorder.start(); mediaRecorder.value = recorder; isRecordingVoice.value = true; recordingSeconds.value = 0
    emit('toggle-voice')
    recordingTimer = setInterval(() => { recordingSeconds.value++; if (recordingSeconds.value >= 300) void finishVoiceRecording() }, 1000)
  } catch (e) { alert('Нет доступа к микрофону') }
}

function finishVoiceRecording(): Promise<void> {
  return new Promise((resolve) => {
    const recorder = mediaRecorder.value
    if (!recorder || recorder.state === 'inactive') return resolve()
    recorder.onstop = () => {
      stopTimer(); stopStreamTracks()
      const blob = new Blob(recordedChunks.value, { type: recorder.mimeType || 'audio/webm' })
      const ext = recorder.mimeType?.includes('mp4') ? 'm4a' : recorder.mimeType?.includes('ogg') ? 'ogg' : 'webm'
      const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: recorder.mimeType || 'audio/webm' })
      isRecordingVoice.value = false; mediaRecorder.value = null; recordedChunks.value = []; emit('toggle-voice')
      attachments.value.push({ id: fileKey(file), kind: 'audio', file, duration: recordingSeconds.value } satisfies AudioAttachment)
      resolve()
    }
    recorder.stop()
  })
}

function cancelVoiceRecording() {
  const r = mediaRecorder.value; if (r && r.state !== 'inactive') { r.onstop = null; r.stop() }
  stopTimer(); stopStreamTracks(); recordedChunks.value = []; mediaRecorder.value = null; isRecordingVoice.value = false; emit('toggle-voice')
}
function toggleVoiceButton() { isRecordingVoice.value ? void finishVoiceRecording() : void startVoiceRecording() }

function handleDrop(e: DragEvent) { 
  if (!e.dataTransfer?.types.includes('Files')) return
  
  e.preventDefault() 
  if (e.dataTransfer?.files.length) addFiles(e.dataTransfer.files) 
}

function handleDragOver(e: DragEvent) { 
  if (e.dataTransfer?.types.includes('Files')) {
    e.preventDefault() 
  }
}

onBeforeUnmount(() => { clearAttachments(); stopTimer(); stopStreamTracks() })
</script>

<template>
  <div class="p-4 bg-transparent absolute bottom-0 left-0 w-full z-20" @dragover="handleDragOver" @drop="handleDrop">
    <InputLoadFile @files-selected="addFiles" />
    <input ref="fileInput" type="file" multiple @change="handleFileInputChange" class="hidden" />
    <input ref="imageInput" type="file" accept="image/*" multiple @change="handleImageInputChange" class="hidden" />

    <div class="w-full max-w-3xl mx-auto flex flex-col gap-4">
      
      <!-- КОНТЕЙНЕР ДЛЯ ФАЙЛОВ И T9 -->
      <div class="relative flex flex-col gap-2">
        
        <!-- T9: absolute bottom-full = выше этого блока -->
       

        <AttachmentsPreview :attachments="attachments" @remove="removeAttachment" />
      </div>

      <!-- ПАНЕЛЬ ВВОДА -->
      <div class="relative">
         <Transition name="slide-up">
          <PredictiveInput v-if="message.length > 0 && !isRecordingVoice" />
        </Transition>
        <div v-if="showGlow" class="chatbox-glow absolute -inset-1 rounded-[2rem] transition-all duration-500 pointer-events-none" :class="isFocused ? 'opacity-35' : 'opacity-20'" />
        <div v-if="showPulse && isFocused" class="chatbox-pulse absolute -inset-0.5 rounded-[2rem] opacity-40 blur-md animate-pulse pointer-events-none" />
        <div class="chatbox-border absolute inset-0 rounded-[2rem] border border-white/10 pointer-events-none" />

        <div v-if="!isRecordingVoice" class="chatbox-panel relative flex items-end gap-2 px-4 py-3 rounded-[1.8rem] border border-white/10 shadow-xl transition-all duration-300" :class="{ 'shadow-sky-500/5': isFocused }">
          
          <button @click="triggerFileUpload" class="flex-shrink-0 p-2 text-slate-400 hover:text-sky-400 hover:bg-white/5 rounded-full transition-all mb-0.5" title="Файл">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" /></svg>
          </button>

          <!-- TEXTAREA -->
          <div class="flex-1 relative min-w-0">
            <textarea
              ref="textareaRef"
              v-model="message"
              @keydown.enter.exact.prevent="handleSend"
              @focus="onFocus"
              @blur="onBlur"
              @input="autoResize"
              placeholder="Напишите сообщение..."
              rows="1"
              wrap="soft"
              class="w-full bg-transparent text-slate-100 placeholder:text-slate-500 focus:outline-none text-sm leading-relaxed resize-none overflow-y-auto max-h-[150px] py-2 break-words whitespace-pre-wrap scrollbar-thin scrollbar-thumb-slate-600"
            ></textarea>
          </div>

          <div class="flex items-center gap-1 mb-0.5">
            <button @click="triggerImageUpload" class="flex-shrink-0 p-2 text-slate-400 hover:text-sky-400 hover:bg-white/5 rounded-full transition-all" title="Фото">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
            </button>
            <button @click="toggleVoiceButton" class="flex-shrink-0 p-2 rounded-full transition-all text-slate-400 hover:text-sky-400 hover:bg-white/5" title="Голос">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3.75 3.75 0 01-3.75-3.75V4.5a3.75 3.75 0 117.5 0v7.5A3.75 3.75 0 0112 15.75z" /></svg>
            </button>
            <button @click="handleSend" :disabled="!canSend" class="flex-shrink-0 w-9 h-9 flex items-center justify-center bg-sky-500 hover:bg-sky-400 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-xl transition-all shadow-lg shadow-sky-500/20 hover:scale-105 active:scale-95" title="Отправить">
              <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" /></svg>
            </button>
          </div>
        </div>

        <!-- Recording Panel -->
        <div v-else class="chatbox-panel relative flex items-center gap-3 px-4 py-4 rounded-[1.8rem] border border-red-400/20 shadow-xl">
          <button @click="cancelVoiceRecording" class="p-2 text-slate-400 hover:text-red-400 rounded-full"><svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" /></svg></button>
          <div class="flex-1 flex items-center gap-2"><span class="w-2.5 h-2.5 rounded-full bg-red-400 animate-pulse" /><span class="text-sm text-slate-200 font-mono">{{ formattedRecordingTime }}</span><span class="text-xs text-slate-500">Запись...</span></div>
          <button @click="finishVoiceRecording" class="w-9 h-9 flex items-center justify-center bg-sky-500 text-white rounded-xl shadow-lg"><svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M6 6h12v12H6z" /></svg></button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chatbox-glow { background: var(--chatbox-glow-bg); filter: var(--chatbox-glow-blur); backdrop-filter: var(--chatbox-glow-backdrop); -webkit-backdrop-filter: var(--chatbox-glow-backdrop); }
.chatbox-pulse { background: var(--chatbox-pulse-bg); backdrop-filter: var(--chatbox-pulse-backdrop); -webkit-backdrop-filter: var(--chatbox-pulse-backdrop); }
.chatbox-border { backdrop-filter: var(--chatbox-border-backdrop); -webkit-backdrop-filter: var(--chatbox-border-backdrop); box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.06), 0 4px 16px rgba(0, 0, 0, 0.25); }
.chatbox-panel { background: var(--chatbox-panel-bg); backdrop-filter: var(--chatbox-panel-backdrop); -webkit-backdrop-filter: var(--chatbox-panel-backdrop); }

.slide-up-enter-active, .slide-up-leave-active { transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1); }
.slide-up-enter-from, .slide-up-leave-to { opacity: 0; transform: translateY(8px) scale(0.95); }
</style>