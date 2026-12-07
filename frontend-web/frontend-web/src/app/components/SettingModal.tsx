"use client";

import { useTranslation } from "react-i18next";
import { useTheme } from "../context/ThemeContext";
import LanguageSwitch from "./LanguageSwitch";
import { Chips, Modal, ui } from "./ui";

export default function SettingModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation("common");
  const { theme, setTheme } = useTheme();
  return (
    <Modal title={t("settings.title")} onClose={onClose}>
      <div className={ui.field}>
        <strong>{t("settings.theme")}</strong>
        <Chips
          label={t("settings.theme")}
          options={(["light", "dark", "system"] as const).map((value) => ({ value, label: t(`settings.theme_options.${value}`) }))}
          value={theme}
          onChange={setTheme}
        />
      </div>
      <div className={ui.field}>
        <strong>{t("settings.language")}</strong>
        <LanguageSwitch />
      </div>
    </Modal>
  );
}
