<script setup lang="ts">
import ChatInput from "../chat-input/ChatInput.vue";
import ChatRoom from "../chat-room/ChatRoom.vue";
</script>

<template>
  <div class="flex flex-col h-full w-full relative">
    <div class="flex-1 overflow-hidden">
      <ChatRoom />
    </div>

    <div class="shrink-0">
      <ChatInput />
    </div>
  </div>
</template>
