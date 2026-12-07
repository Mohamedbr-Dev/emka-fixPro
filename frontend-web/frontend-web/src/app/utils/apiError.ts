// First message of an API refusal ({field: [message]} or {detail: message}), if there is one.
export default function apiError(error: any): { field: string; message: string } | null {
  const data = error?.response?.data;
  if (!data || typeof data !== "object") return null;
  const [field, value] = Object.entries(data)[0] ?? [];
  if (!field) return null;
  return { field, message: String(Array.isArray(value) ? value[0] : value) };
}
