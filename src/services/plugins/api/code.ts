// src/services/plugins/api/code.ts
import { codeLanguageRegistry } from "@/config/codeLanguages";

export const codeAPI = {
  
  registerLanguage: (languageId: string, extension: string) => {
    codeLanguageRegistry.registerLanguage(languageId, extension);
  },

  unregisterLanguage: (languageId: string) => {
    codeLanguageRegistry.unregisterLanguage(languageId);
  },
};
