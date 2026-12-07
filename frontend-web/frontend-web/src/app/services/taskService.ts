import API from "./apiConfig";

export interface Task {
  id: number;
  description: string;
  statut: string;
  date_debut: string;
  date_fin: string | null;
  technicien: number | null;
  isAI: boolean;
  priority: "normal" | "urgent";
}

export interface Technicien {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  image: string | null;
}

export const DONE = "Terminé";

const taskService = {
  list: async (): Promise<Task[]> => (await API.get<Task[]>("/taches/")).data,

  create: async (task: Omit<Task, "id" | "date_fin" | "statut">): Promise<Task> =>
    (await API.post<Task>("/taches/", task)).data,

  update: async (id: number, changes: Partial<Omit<Task, "id">>): Promise<Task> =>
    (await API.patch<Task>(`/taches/${id}/`, changes)).data,

  complete: async (id: number): Promise<void> => {
    await API.post(`/taches/${id}/accomplir/`);
  },

  remove: async (id: number): Promise<void> => {
    await API.delete(`/taches/${id}/`);
  },

  techniciens: async (): Promise<Technicien[]> => (await API.get<Technicien[]>("/techniciens/")).data,
};

export default taskService;
