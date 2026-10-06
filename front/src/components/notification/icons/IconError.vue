<template>
  <svg class="shake-error" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path class="draw-cross" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12" />
  </svg>
</template>

<style scoped>
.draw-cross {
  stroke-dasharray: 40;
  stroke-dashoffset: 40;
  animation: draw 0.4s ease-out forwards;
}
.shake-error {
  animation: shake 0.4s cubic-bezier(.36,.07,.19,.97) both;
  animation-delay: 0.2s; /* трясется сразу после отрисовки */
}

@keyframes draw {
  to { stroke-dashoffset: 0; }
}
@keyframes shake {
  10%, 90% { transform: translate3d(-1px, 0, 0); }
  20%, 80% { transform: translate3d(2px, 0, 0); }
  30%, 50%, 70% { transform: translate3d(-2px, 0, 0); }
  40%, 60% { transform: translate3d(2px, 0, 0); }
}
</style>