<script setup lang="ts">
import {ref,onMounted,onBeforeUnmount} from "vue";
import {Info,LayoutGrid, MessageSquare, Network} from "lucide-vue-next";

defineProps<{ modes: {id:string;name:string}[]; selected?:string }>();
const emit = defineEmits<{select:[id:string]}>();
const open = ref(false);
const screen=window.matchMedia("(max-width:767px)");
const mobile=ref(screen.matches);
const ready=ref(false);
const menu=ref<HTMLElement>();
function closeOutside(event:PointerEvent){
  if(mobile.value && open.value && !event.composedPath().includes(menu.value!))open.value=false;
}
function updateScreen(){mobile.value=screen.matches;open.value=false}
onMounted(()=>{ready.value=true;screen.addEventListener("change",updateScreen);document.addEventListener("pointerdown",closeOutside)});
onBeforeUnmount(()=>{screen.removeEventListener("change",updateScreen);document.removeEventListener("pointerdown",closeOutside)});

function select(id:string) {
  emit("select", id);
  open.value = false;
}
</script>

<template>
  <Teleport v-if="ready" to="#phone-view-menu" :disabled="!mobile" defer>
  <div v-if="modes.length" ref="menu" class="mode-menu" @pointerenter="!mobile && $event.pointerType==='mouse' && (open=true)" @pointerleave="!mobile && $event.pointerType==='mouse' && (open=false)" @keydown.esc.stop="open=false">
    <button type="button" class="trigger" aria-label="Режим просмотра чатов" :aria-expanded="open" @click="open=mobile ? !open : true">
      <template v-if="mobile"><LayoutGrid :size="20"/>Виды</template><Info v-else :size="20" />
    </button>
    <Transition :name="mobile ? 'rise' : 'reveal'">
      <nav v-if="open" class="panel" aria-label="Режимы просмотра">
        <button type="button" :aria-pressed="!selected" @click="select('')">
          <MessageSquare :size="16"/> Переписка
        </button>
        <button v-for="mode in modes" :key="mode.id" type="button" :aria-pressed="selected===mode.id" @click="select(mode.id)">
          <Network :size="16"/> {{ mode.name }}
        </button>
      </nav>
    </Transition>
  </div>
  </Teleport>
</template>

<style scoped>
.mode-menu{position:absolute;top:1rem;right:1rem;z-index:30;display:grid;justify-items:end}
.trigger,.panel{border:1px solid var(--menu-border);border-radius:16px;background:color-mix(in srgb,var(--menu-bg) 78%,transparent);color:var(--color-on-surface);backdrop-filter:blur(18px);box-shadow:var(--menu-shadow)}
.trigger{display:grid;place-items:center;width:42px;height:42px;animation:breathe 2.8s ease-in-out infinite;transition:transform .35s ease}

.panel{position:absolute;top:100%;right:0;display:grid;gap:5px;min-width:172px;padding:6px;transform-origin:top right}
.panel button{position:relative;display:flex;align-items:center;gap:9px;padding:8px 10px;border-radius:10px;white-space:nowrap;overflow:hidden;text-align:left}
.panel button :deep(svg){color:var(--color-accent);transition:transform .25s}
.panel button[aria-pressed=true]{background:var(--menu-hover)}

.panel button::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(115deg,transparent 28%,rgb(255 255 255 / 18%),transparent 72%);transform:translateX(-110%)}
@media(min-width:768px) and (hover:hover) and (pointer:fine){
.trigger:hover{transform:rotate(12deg)}
.panel button:hover{background:var(--menu-hover)}
.panel button:hover :deep(svg){transform:rotate(-9deg) scale(1.12)}
.panel button:hover::after{animation:shine .6s ease}
}
.reveal-enter-active,.reveal-leave-active{transition:opacity .25s,transform .35s cubic-bezier(.16,1,.3,1),filter .25s}
.reveal-enter-from,.reveal-leave-to{opacity:0;transform:translateY(-8px) scale(.9);filter:blur(5px)}
@keyframes shine{to{transform:translateX(110%)}}
@keyframes breathe{50%{box-shadow:0 0 0 6px color-mix(in srgb,var(--color-accent) 10%,transparent)}}
@media(prefers-reduced-motion:reduce){*,*::after{animation:none!important;transition:none!important}}
@media(max-width:767px){
.trigger{width:100%;height:100%;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:3px;font-size:12px;border:0;background:none;box-shadow:none;animation:none;transform:none}
.trigger[aria-expanded=true]{color:var(--color-accent)}
.panel{top:auto;bottom:100%;right:0;margin-bottom:10px;width:min(252px,calc(100vw - 32px));border-radius:22px;padding:8px;transform-origin:bottom center;background:var(--color-surface-container)}
.panel button{min-height:44px}
.trigger:active,.panel button:active{background:var(--menu-hover)}
.rise-enter-active{transition:opacity .2s ease,transform .32s cubic-bezier(.16,1,.3,1)}
.rise-leave-active{transition:opacity .15s ease,transform .18s ease}
.rise-enter-from,.rise-leave-to{opacity:0;transform:translateY(12px) scale(.97)}
}
</style>
