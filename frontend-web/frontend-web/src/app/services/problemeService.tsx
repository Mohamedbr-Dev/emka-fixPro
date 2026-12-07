import API from "./apiConfig";

export type AIStatus = "pending" | "done" | "failed" | null;

export const STATUS_LABELS: Record<string, string> = {
  ouvert: "operator_form.status_open",
  en_cours: "operator_form.status_processing",
  resolu: "operator_form.status_resolved",
  ferme: "operator_form.status_closed",
};

interface Person {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
}

export interface Probleme {
  id: number;
  description: string;
  status: string;
  dateSignalement: string;
  dateResolution: string | null;
  machine: { id: number; nom: string; type: string; statut: string };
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
  ai_image_analysis: string | null;
  ai_technician_status: AIStatus;
  ai_technician_analysis: string | null;
  ai_technician_solutions: string | null;
  ai_technician_precautions: string | null;
}

const problemeService = {
  // Django stores the report and starts the AI analysis in the background.
  create: async (formData: FormData): Promise<Probleme> =>
    (await API.post<Probleme>("/problemes/", formData)).data,

  list: async (): Promise<Probleme[]> => (await API.get<Probleme[]>("/problemes/")).data,

  update: async (
    id: number,
    changes: { status?: string; technicien_id?: number | null },
  ): Promise<Probleme> => (await API.patch<Probleme>(`/problemes/${id}/`, changes)).data,

  get: async (id: number): Promise<Probleme> =>
    (await API.get<Probleme>(`/problemes/${id}/`)).data,

  retryAnalysis: async (id: number, language: string): Promise<void> => {
    await API.post(`/problemes/${id}/analyze/`, { language });
  },

  requestTechnicianAnalysis: async (id: number, language: string): Promise<void> => {
    await API.post(`/problemes/${id}/analyze-technician/`, { language });
  },

  recordAcceptance: async (id: number, accepted: boolean): Promise<void> => {
    await API.post("/problemes/record-acceptance/", { probleme_id: id, accepted });
  },
};

export default problemeService;
