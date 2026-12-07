import API from "./apiConfig";

export interface Rapport {
  id: number;
  date_creation: string;
  type: string | null;
  contenu: string;
  auteur: { id: number; username: string; first_name: string; last_name: string } | null;
}

const rapportService = {
  ajouterRapport: async (data: { type: string; contenu: string }): Promise<Rapport | null> => {
    try {
      const res = await API.post<Rapport>("/rapports/", data);
      return res.data;
    } catch (err) {
      console.error("Échec de l'envoi du rapport", err);
      return null;
    }
  },

  list: async (): Promise<Rapport[]> => (await API.get<Rapport[]>("/rapports/")).data,

  remove: async (id: number): Promise<void> => {
    await API.delete(`/rapports/${id}/`);
  },
};

export default rapportService;
