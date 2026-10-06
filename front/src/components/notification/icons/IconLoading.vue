<template>
  <svg class="icon-loading" fill="none" viewBox="0 0 24 24">
    <circle class="circle-bg" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
    <path class="circle-path" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
  </svg>
</template>

<style scoped>
.circle-bg {
  opacity: 0.25;
}
.circle-path {
  opacity: 0.75;
}
.icon-loading {
  animation: spin 1s linear infinite;
}
@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
</style>