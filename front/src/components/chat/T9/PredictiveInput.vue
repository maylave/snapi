<template>
  <!-- 
    Тонкий минималистичный T9
    h-7: фиксированная маленькая высота (28px)
    bg-black/40: легкий темный фон вместо тяжелого slate
    rounded-lg: меньшее скругление для строгости
    text-[11px]: очень мелкий текст
  -->
  <div class="absolute -top-2 left-8 mb-1.5 z-40 pointer-events-none w-fit max-w-full">
    <div class="bg-sky-800/25 backdrop-blur-sm px-2.5 py-1    shadow-sm pointer-events-auto flex items-center gap-2 overflow-x-auto no-scrollbar rounded-md border-b border-white/3">
      <button
        v-for="word in ['Привет', 'Как дела?', 'Спасибо', 'Файл', 'Пока','Привет', 'Как дела?', 'Спасибо', 'Файл', 'Пока']"
        :key="word"
        class="text-[14px] leading-none text-slate-400 hover:text-sky-300 transition-colors duration-150 select-none cursor-pointer whitespace-nowrap font-normal"
      >
        {{ word }}  
      </button>
    </div>
  </div>
</template>

<style scoped>
/* Скрываем скроллбар, но оставляем прокрутку свайпом на мобильных */
.no-scrollbar::-webkit-scrollbar {
  display: none;
}
.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
</style>