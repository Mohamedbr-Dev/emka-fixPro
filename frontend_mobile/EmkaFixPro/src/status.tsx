import { useTranslation } from "react-i18next";
import { Cog, Cpu, Factory, Forklift, LucideIcon, Wind, Zap } from "lucide-react-native";
import { Badge, Tone } from "./ui";

// The values stored by the API, their text and colour.
type Labels = Record<string, { key: string; tone: Tone }>;

export const MACHINE: Labels = {
  Fonctionnel: { key: "machine.functional", tone: "ok" },
  "En panne": { key: "machine.broken", tone: "danger" },
  Maintenance: { key: "machine.inMaintenance", tone: "warn" },
};
export const PROBLEM: Labels = {
  ouvert: { key: "operator_form.status_open", tone: "danger" },
  en_cours: { key: "operator_form.status_processing", tone: "warn" },
  resolu: { key: "operator_form.status_resolved", tone: "ok" },
  ferme: { key: "operator_form.status_closed", tone: "neutral" },
};
export const SEVERITY: Labels = {
  high: { key: "operator_form.severity_high", tone: "danger" },
  medium: { key: "operator_form.severity_medium", tone: "warn" },
  low: { key: "operator_form.severity_low", tone: "ok" },
};
export const REQUEST: Labels = {
  pending: { key: "notification_modal.status_pending", tone: "warn" },
  approved: { key: "notification_modal.status_approved", tone: "ok" },
  rejected: { key: "notification_modal.status_rejected", tone: "neutral" },
};
export const ROLE: Record<string, string> = {
  Admin: "role_selection.role_admin",
  Responsable: "role_selection.role_responsable",
  Technicien: "role_selection.role_technicien",
  Magasinier: "role_selection.role_magasinier",
  Operateur: "role_selection.role_operateur",
};

export function Status({ of, value }: { of: Labels; value: string | null }) {
  const { t } = useTranslation();
  if (!value) return null;
  return <Badge tone={of[value]?.tone ?? "neutral"} label={of[value] ? t(of[value].key) : value} />;
}

// Types are free text: guess an icon from the usual French and English words.
const ICONS: [RegExp, LucideIcon][] = [
  [/lectri/i, Zap],
  [/robot|cnc|usin|mach/i, Cpu],
  [/convoy|manut|levage/i, Forklift],
  [/pneum|air|compress|ventil/i, Wind],
  [/hydrau|press|m[ée]can/i, Cog],
];
export const machineIcon = (type: string) => ICONS.find(([pattern]) => pattern.test(type))?.[1] ?? Factory;
