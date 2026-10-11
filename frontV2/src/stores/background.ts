import type { ChatBackground } from "@/types/background";
import { defineStore } from "pinia";
import { ref, computed } from "vue";

export const useBackgroundStore = defineStore("background", () => {
  // Состояние
  const currentBackgroundId = ref<string>("default");

  const backgrounds = ref<ChatBackground[]>([
    {
      id: "default",
      name: "Тёмный",
      type: "solid",
      value: "#1e293b",
      preview: "bg-slate-800",
    },
    {
      id: "light",
      name: "Светлый",
      type: "solid",
      value: "#f8fafc",
      preview: "bg-slate-50",
    },
    {
      id: "gradient-blue-purple",
      name: "Сине-фиолетовый",
      type: "gradient",
      value: "from-blue-500 to-purple-600",
      preview: "bg-gradient-to-br from-blue-500 to-purple-600",
    },
    {
      id: "gradient-green-teal",
      name: "Зелёно-бирюзовый",
      type: "gradient",
      value: "from-green-500 to-teal-600",
      preview: "bg-gradient-to-br from-green-500 to-teal-600",
    },
    {
      id: "pattern-dots",
      name: "Точки",
      type: "pattern",
      value: "radial-gradient(circle, #475569 1px, transparent 1px)",
      preview: "bg-[radial-gradient(circle,#475569_1px,transparent_1px)]",
    },
    {
      id: "temp-image-url",
      name: "Фото из интернета",
      type: "image",
      value:
        "https://images.wallpaperscraft.ru/image/single/astronavt_skafandr_otrazhenie_144426_3840x2160.jpg",
      preview:
        "https://images.wallpaperscraft.ru/image/single/astronavt_skafandr_otrazhenie_144426_3840x2160.jpg",
    },
  ]);

  // Геттеры
  const currentBackground = computed((): ChatBackground => {
    const bg = backgrounds.value.find(
      (b) => b.id === currentBackgroundId.value,
    );

    return bg || backgrounds.value[0]!;
  });

  const availableBackgrounds = computed(() => backgrounds.value);

  const backgroundStyle = computed(() => {
    const bg = currentBackground.value;

    switch (bg.type) {
      case "solid":
        return {
          backgroundColor: bg.value,
        };

      case "gradient":
        return {
          backgroundImage: `linear-gradient(to bottom right, var(--tw-gradient-stops))`,
        };

      case "pattern":
        return {
          backgroundImage: bg.value,
          backgroundSize: "20px 20px",
        };

      case "image":
        return {
          backgroundImage: `url(${bg.value})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
        };

      default:
        return {};
    }
  });

  // Действия
  const setBackground = (backgroundId: string) => {
    const bg = backgrounds.value.find((b) => b.id === backgroundId);
    if (bg) {
      currentBackgroundId.value = backgroundId;
      localStorage.setItem("chat-background-id", backgroundId);
    }
  };

  const addBackground = (background: ChatBackground) => {
    backgrounds.value.push(background);
  };

  const removeBackground = (backgroundId: string) => {
    const index = backgrounds.value.findIndex((bg) => bg.id === backgroundId);
    if (index !== -1 && backgroundId !== "default") {
      backgrounds.value.splice(index, 1);
      if (currentBackgroundId.value === backgroundId) {
        currentBackgroundId.value = "default";
      }
    }
  };

  const resetBackground = () => {
    currentBackgroundId.value = "default";
  };

  const loadSavedBackground = () => {
    const savedId = localStorage.getItem("chat-background-id");
    if (savedId) {
      const bg = backgrounds.value.find((b) => b.id === savedId);
      if (bg) {
        currentBackgroundId.value = savedId;
      }
    }
  };

  // Загружаем сохранённый фон при инициализации
  loadSavedBackground();

  return {
    // State
    currentBackgroundId,
    backgrounds,

    // Getters
    currentBackground,
    availableBackgrounds,
    backgroundStyle,

    // Actions
    setBackground,
    addBackground,
    removeBackground,
    resetBackground,
    loadSavedBackground,
  };
});
