import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { getLocales } from "expo-localization";
import ar from "./locales/ar.json";
import en from "./locales/en.json";
import fr from "./locales/fr.json";
import storage from "./storage";

export const LANGUAGES = [
  { value: "fr", label: "Français" },
  { value: "en", label: "English" },
  { value: "ar", label: "العربية" },
];

export async function startI18n() {
  const wanted = (await storage.get("language")) ?? getLocales()[0]?.languageCode ?? "fr";
  await i18n.use(initReactI18next).init({
    lng: LANGUAGES.some((l) => l.value === wanted) ? wanted : "fr",
    fallbackLng: "fr",
    resources: { fr: { translation: fr }, en: { translation: en }, ar: { translation: ar } },
    interpolation: { escapeValue: false },
  });
}

export async function setLanguage(language: string) {
  await i18n.changeLanguage(language);
  await storage.set("language", language);
}

export default i18n;
