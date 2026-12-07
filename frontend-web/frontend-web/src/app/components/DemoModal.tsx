"use client";

import { useTranslation } from "react-i18next";
import DemoRoles from "./DemoRoles";
import { Modal, ui } from "./ui";

export default function DemoModal({ roles, onClose }: { roles: string[]; onClose: () => void }) {
  const { t } = useTranslation("common");
  return (
    <Modal title={t("demo.title")} onClose={onClose}>
      <p className={ui.muted}>{t("demo.text")}</p>
      <DemoRoles roles={roles} />
    </Modal>
  );
}
