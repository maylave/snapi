<template>
  <svg fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path class="draw-check" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7" />
  </svg>
</template>

<style scoped>
.draw-check {
  stroke-dasharray: 40;
  stroke-dashoffset: 40;
  animation: draw 0.6s cubic-bezier(0.65, 0, 0.45, 1) forwards;
}
@keyframes draw {
  to { stroke-dashoffset: 0; }
}
</style>