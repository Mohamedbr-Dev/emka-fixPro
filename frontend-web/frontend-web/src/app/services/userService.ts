import API from "./apiConfig";
import type { User } from "../context/AuthContext";

// A person allowed to create an account.
export interface Employee {
  id: number;
  nomuc: string; // last name
  prenomuc: string; // first name
  numidentifuc: number;
}

const userService = {
  list: async (): Promise<User[]> => (await API.get<User[]>("/users/")).data,
  create: async (data: FormData) => { await API.post("/users/", data); },
  update: async (id: number, data: FormData) => { await API.patch(`/users/${id}/`, data); },
  remove: async (id: number) => { await API.delete(`/users/${id}/`); },

  employees: async (): Promise<Employee[]> => (await API.get<Employee[]>("/company/")).data,
  createEmployee: async (data: Record<string, string>) => { await API.post("/company/", data); },
  updateEmployee: async (id: number, data: Record<string, string>) => { await API.patch(`/company/${id}/`, data); },
  removeEmployee: async (id: number) => { await API.delete(`/company/${id}/`); },
};

export default userService;
