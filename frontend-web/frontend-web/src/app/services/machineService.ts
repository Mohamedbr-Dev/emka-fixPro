import API from "./apiConfig";

export interface Machine {
  id: number;
  nom: string;
  type: string;
  statut: string;
  dateDerniereMaintenance: string;
  image: string | null;
}

const machineService = {
  list: async (): Promise<Machine[]> => (await API.get<Machine[]>("/machines/")).data,

  create: async (data: FormData): Promise<Machine> => (await API.post<Machine>("/machines/", data)).data,

  update: async (id: number, data: FormData): Promise<Machine> =>
    (await API.patch<Machine>(`/machines/${id}/`, data)).data,

  remove: async (id: number): Promise<void> => {
    await API.delete(`/machines/${id}/`);
  },
};

export default machineService;
