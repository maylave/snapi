<script setup lang="ts">
import LayoutBackground from "@/components/ChatHome/layout/LayoutBackground.vue";
import LayoutInfo from "@/components/ChatHome/layout/LayoutInfo.vue";
import LayoutMain from "@/components/ChatHome/layout/LayoutMain.vue";
import LayoutSidebar from "@/components/ChatHome/layout/LayoutSidebar.vue";
</script>

<template>
  <div class="relative flex h-screen w-full overflow-hidden text-white">
    <LayoutBackground class="absolute inset-0 z-0" />

    <LayoutSidebar
      class="relative z-10 hidden md:flex md:w-80 flex-shrink-0 bg-black/40 backdrop-blur-md border-r border-white/10"
    />

    <LayoutMain class="relative z-10 flex-1 bg-transparent" />

    <LayoutInfo
      class="relative z-10 hidden lg:flex lg:w-80 flex-shrink-0 bg-[#2d1b4e]/60 backdrop-blur-xl border-l border-white/10"
    />
  </div>
</template>
