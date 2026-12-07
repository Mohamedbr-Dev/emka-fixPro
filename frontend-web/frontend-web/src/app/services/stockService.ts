import API from "./apiConfig";

export interface Stock {
  id: number;
  name: string;
  content: string;
  capacite: number;
  capacite_utilisee: number;
  capacite_libre: number;
}

export interface StockPiece {
  id: number;
  quantite: number;
  piece: {
    id: number;
    name: string;
    reference: string;
    categorie: string;
    quantite: number;
    prxUnitaire: number;
    condition: string;
    image_list: { id: number; image: string }[];
  };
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

type StockFields = Pick<Stock, "name" | "content" | "capacite">;

const stockService = {
  list: async (): Promise<Stock[]> => (await API.get<Stock[]>("/stocks/")).data,

  create: async (data: StockFields): Promise<Stock> => (await API.post<Stock>("/stocks/", data)).data,

  update: async (id: number, data: StockFields): Promise<Stock> =>
    (await API.patch<Stock>(`/stocks/${id}/`, data)).data,

  remove: async (id: number): Promise<void> => {
    await API.delete(`/stocks/${id}/`);
  },

  pieces: async (stockId: string): Promise<StockPiece[]> =>
    (await API.get<StockPiece[]>("/stockpieces/", { params: { stock: stockId } })).data,

  createPiece: async (data: FormData): Promise<void> => {
    await API.post("/pieces/", data);
  },

  updatePiece: async (id: number, data: FormData): Promise<void> => {
    await API.patch(`/pieces/${id}/`, data);
  },

  removePiece: async (id: number): Promise<void> => {
    await API.delete(`/pieces/${id}/`);
  },

  requests: async (): Promise<PieceRequest[]> => (await API.get<PieceRequest[]>("/request-piece/")).data,

  request: async (id: number): Promise<PieceRequest> => (await API.get<PieceRequest>(`/request-piece/${id}/`)).data,

  requestPiece: async (data: { piece: number; stock: number; quantite: number; comment: string }): Promise<void> => {
    await API.post("/request-piece/", data);
  },

  answerRequest: async (id: number, action: "approve" | "reject"): Promise<void> => {
    await API.post(`/request-piece/${id}/${action}/`);
  },
};

export default stockService;
