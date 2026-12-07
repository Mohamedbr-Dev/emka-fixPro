import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";

const subscribe = () => () => {};

// Translations are fetched by the browser, so the server never has them. This
// keeps `ready` false on the server and during hydration, so that both render
// the same loading state instead of raw keys.
export default function useClientTranslation() {
  const { t, i18n, ready } = useTranslation("common");
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return { t, i18n, ready: ready && hydrated };
}
