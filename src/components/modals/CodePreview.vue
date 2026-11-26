<script setup lang="ts">
import { computed } from "vue";
import hljs from "highlight.js";
// Подключите нужную тему. Например:
import "highlight.js/styles/atom-one-dark.css";

const props = defineProps<{
  code: string;
  language: string;
}>();

const escapeHtml = (text: string) => {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
};

const highlightedCode = computed(() => {
  if (!props.code) return "";

  try {
    if (props.language && hljs.getLanguage(props.language)) {
      return hljs.highlight(props.code, { language: props.language }).value;
    }
    return hljs.highlightAuto(props.code).value;
  } catch (error) {
    console.error("Ошибка подсветки синтаксиса:", error);
    return escapeHtml(props.code);
  }
});
</script>

<template>
  <div
    class="code-preview-container relative w-full overflow-x-auto text-xs font-mono"
  >
    <pre class="m-0 p-2"><code 
      class="hljs !bg-transparent !p-0" 
      :class="language" 
      v-html="highlightedCode"
    ></code></pre>
  </div>
</template>

<style scoped>
.code-preview-container::-webkit-scrollbar {
  height: 6px;
  width: 6px;
}
.code-preview-container::-webkit-scrollbar-track {
  background: transparent;
}
.code-preview-container::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.15);
  border-radius: 4px;
}
.code-preview-container:hover::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.25);
}

pre code.hljs {
  white-space: pre;
  word-wrap: normal;
  display: block;
}
</style>
