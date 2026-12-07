export interface Person {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
}

export interface User extends Person {
  email: string;
  role: string;
  demo: boolean;
  uploads: boolean;
  numidentif?: number;
  numtel?: string | null;
}

export interface Machine {
  id: number;
  nom: string;
  type: string;
  statut: string;
  dateDerniereMaintenance: string;
}

export type AIStatus = "pending" | "done" | "failed" | null;

export interface Problem {
  id: number;
  description: string;
  status: string;
  dateSignalement: string;
  dateResolution: string | null;
  machine: Machine;
  operateur: Person | null;
  technicien: Person | null;
  images: { id: number; url: string }[];
  ai_status: AIStatus;
  ai_analysis: string | null;
  ai_recommendations: string | null;
  ai_estimated_time: string | null;
  ai_potential_causes: string[] | null;
  ai_severity: "low" | "medium" | "high" | null;
  ai_required_tools: string[] | null;
  ai_technician_status: AIStatus;
  ai_technician_analysis: string | null;
  ai_technician_solutions: string | null;
  ai_technician_precautions: string | null;
}

export interface Task {
  id: number;
  description: string;
  statut: string;
  date_debut: string;
  technicien: number | null;
  isAI: boolean;
  priority: "normal" | "urgent";
}

export interface Store {
  id: number;
  name: string;
  content: string;
  capacite: number;
  capacite_utilisee: number;
  capacite_libre: number;
}

export interface StoredPiece {
  id: number;
  quantite: number;
  piece: { id: number; name: string; reference: string; categorie: string; prxUnitaire: number };
}

export interface PieceRequest {
  id: number;
  piece: { id: number; name: string; reference: string };
  stock: { id: number; name: string };
  quantite: number;
  comment: string | null;
  status: string;
  created_at: string;
  requester: { id: number; username: string } | null;
}

export interface Report {
  id: number;
  date_creation: string;
  type: string | null;
  contenu: string;
  auteur: Person | null;
}

export interface Notification {
  id: number;
  message: string;
  kind: string;
  created_at: string;
  read: boolean;
  sender_username: string | null;
  probleme_details: { id: number; machine_name: string } | null;
  piece_request_details: { id: number; quantite: number; piece: { name: string } } | null;
}

interface Kpi {
  value: number | null;
  previous: number | null;
}

export interface Dashboard {
  kpis: Record<"failures" | "mttr" | "mtbf" | "availability" | "parts_cost", Kpi>;
  alerts: (
    | { kind: "repeated_failures"; machine: string; count: number; days: number }
    | { kind: "availability_drop"; points: number }
    | { kind: "maintenance_due"; machine: string; days: number }
  )[];
}

// Same policies as the API.
export const TEAM = ["Admin", "Responsable", "Technicien"];
export const MANAGERS = ["Admin", "Responsable"];
export const STOREKEEPERS = ["Admin", "Magasinier"];

export const personName = (p: Person) => `${p.first_name} ${p.last_name}`.trim() || p.username;
