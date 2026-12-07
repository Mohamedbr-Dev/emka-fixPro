"use client";

import { Cog, Cpu, Factory, Forklift, LucideIcon, Wind, Zap } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge, Tone } from "./ui";

// The values stored by the API, their translation key and colour, in one place.
type Labels = Record<string, { key: string; tone: Tone }>;

export const MACHINE_STATUS: Labels = {
  Fonctionnel: { key: "machine.functional", tone: "ok" },
  "En panne": { key: "machine.broken", tone: "danger" },
  Maintenance: { key: "machine.inMaintenance", tone: "warn" },
};

export const PROBLEM_STATUS: Labels = {
  ouvert: { key: "operator_form.status_open", tone: "danger" },
  en_cours: { key: "operator_form.status_processing", tone: "warn" },
  resolu: { key: "operator_form.status_resolved", tone: "ok" },
  ferme: { key: "operator_form.status_closed", tone: "neutral" },
};

const SEVERITY: Labels = {
  high: { key: "operator_form.severity_high", tone: "danger" },
  medium: { key: "operator_form.severity_medium", tone: "warn" },
  low: { key: "operator_form.severity_low", tone: "ok" },
};

const REQUEST_STATUS: Labels = {
  pending: { key: "notification_modal.status_pending", tone: "warn" },
  approved: { key: "notification_modal.status_approved", tone: "ok" },
  rejected: { key: "notification_modal.status_rejected", tone: "neutral" },
};

export const TASK_STATUS: Labels = {
  "En attente": { key: "techni_form.status_pending", tone: "neutral" },
  "En cours": { key: "techni_form.status_in_progress", tone: "warn" },
  "Terminé": { key: "techni_form.status_done", tone: "ok" },
};

const statusBadge = (labels: Labels) =>
  function StatusBadge({ value }: { value: string | null }) {
    const { t } = useTranslation("common");
    if (!value) return <span aria-hidden>—</span>;
    const label = labels[value];
    return <Badge tone={label?.tone ?? "neutral"}>{label ? t(label.key) : value}</Badge>;
  };

export const MachineStatus = statusBadge(MACHINE_STATUS);
export const ProblemStatus = statusBadge(PROBLEM_STATUS);
export const Severity = statusBadge(SEVERITY);
export const RequestStatus = statusBadge(REQUEST_STATUS);
export const TaskStatus = statusBadge(TASK_STATUS);

export function RoleName({ role }: { role: string }) {
  const { t } = useTranslation("common");
  return <>{t(`role_selection.role_${role.toLowerCase()}`)}</>;
}

// Types are free text: guess an icon from the usual French and English words.
const TYPE_ICONS: [RegExp, LucideIcon][] = [
  [/lectri/i, Zap],
  [/robot|cnc|usin|mach/i, Cpu],
  [/convoy|manut|levage/i, Forklift],
  [/pneum|air|compress|ventil/i, Wind],
  [/hydrau|press|m[ée]can/i, Cog],
];

export function MachineIcon({ type, size = 40 }: { type: string; size?: number }) {
  const Icon = TYPE_ICONS.find(([pattern]) => pattern.test(type))?.[1] ?? Factory;
  return <Icon size={size} strokeWidth={1.5} aria-hidden />;
}
