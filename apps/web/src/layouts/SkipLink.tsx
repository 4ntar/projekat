import { useTranslation } from "react-i18next";

export function SkipLink() {
  const { t } = useTranslation();
  return (
    <a
      href="#main"
      className="fixed top-2 left-2 z-[100] -translate-y-20 rounded-md bg-green-900 px-4 py-2.5 text-body-sm font-semibold text-white shadow-lg transition-transform focus-visible:translate-y-0"
    >
      {t("nav.skipToContent")}
    </a>
  );
}
