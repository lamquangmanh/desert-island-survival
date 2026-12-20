import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import vi from "./locales/vi.json";

/**
 * Supported UI languages. To add one, copy `locales/vi.json` to
 * `locales/<code>.json`, translate every value (keep the keys), and register
 * it here. `npm test` fails if a locale is missing or has extra keys.
 */
export const LANGUAGES = [
  { code: "vi", resource: vi },
  { code: "en", resource: en },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

export const FALLBACK_LANGUAGE: LanguageCode = "vi";
export const LANGUAGE_STORAGE_KEY = "island.language";

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: Object.fromEntries(
      LANGUAGES.map((language) => [
        language.code,
        { translation: language.resource },
      ]),
    ),
    fallbackLng: FALLBACK_LANGUAGE,
    supportedLngs: LANGUAGES.map((language) => language.code),
    load: "languageOnly",
    // Quest objective keys such as "signal:north" contain colons.
    nsSeparator: false,
    interpolation: { escapeValue: false },
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      caches: ["localStorage"],
    },
  });

function syncDocumentLanguage(language: string): void {
  if (typeof document !== "undefined") {
    document.documentElement.lang = language;
  }
}

syncDocumentLanguage(i18n.resolvedLanguage ?? FALLBACK_LANGUAGE);
i18n.on("languageChanged", syncDocumentLanguage);

export const t = i18n.t.bind(i18n);
export default i18n;
