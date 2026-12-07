import API from "./apiConfig";

interface Kpi {
  value: number | null;
  previous: number | null;
}

export type DashboardAlert =
  | { kind: "repeated_failures"; machine: string; count: number; days: number }
  | { kind: "availability_drop"; points: number }
  | { kind: "maintenance_due"; machine: string; days: number };

export interface Dashboard {
  kpis: Record<"failures" | "mttr" | "mtbf" | "availability" | "parts_cost", Kpi>;
  months: { month: string; failures: number; mttr: number | null; mtbf: number | null; availability: number | null }[];
  failures_by_type: { type: string; count: number }[];
  alerts: DashboardAlert[];
}

const dashboardService = {
  get: async (): Promise<Dashboard> => (await API.get<Dashboard>("/dashboard/")).data,
};

export default dashboardService;
