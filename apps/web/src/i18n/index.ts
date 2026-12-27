import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import { languages, resources } from "./resources";

i18n.on("languageChanged", (language) => {
  document.documentElement.lang = language;
});

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    supportedLngs: Object.keys(languages),
    fallbackLng: "en",
    defaultNS: "shared",
    fallbackNS: "shared",
    // The texts are already here, so be ready before the first render.
    initAsync: false,
    // React escapes them.
    interpolation: { escapeValue: false },
    detection: {
      // The one chosen before, or else the browser's.
      order: ["localStorage", "navigator"],
      lookupLocalStorage: "agrat-language",
      caches: ["localStorage"],
      // en-GB is English too.
      convertDetectedLanguage: (language) => language.split("-")[0],
    },
  });

// For names inside a sentence.
i18n.services.formatter?.add("lowercase", (text: string, language) =>
  text.toLocaleLowerCase(language),
);

export default i18n;
