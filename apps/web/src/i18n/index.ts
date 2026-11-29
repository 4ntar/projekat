import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { bs } from "./bs";

// Bosnian is the default and fallback. English and other variants plug in as extra
// resource bundles without touching components (docs/ARCHITECTURE.md §2.2).
void i18n.use(initReactI18next).init({
  resources: { bs: { translation: bs } },
  lng: "bs",
  fallbackLng: "bs",
  supportedLngs: ["bs"],
  interpolation: { escapeValue: false }, // React escapes output
  returnNull: false,
});

export default i18n;
