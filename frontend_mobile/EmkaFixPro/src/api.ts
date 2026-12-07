// Talks to Django. The phone has no cookies: it keeps a pair of tokens and sends
// the access token in a header.

export interface Store {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string | null) => Promise<void>;
}

export class ApiError extends Error {
  // status 0: no answer from the server
  constructor(public status: number, public data: any = null) {
    super(`API error ${status}`);
  }
}

const TIMEOUT = 100_000; // a sleeping free server needs up to a minute

export function normalizeServer(typed: string): string {
  const text = typed.trim().replace(/\/+$/, "");
  if (/^https?:\/\//.test(text)) return text;
  const local = /^(localhost|\d+\.\d+\.\d+\.\d+)([:/]|$)/.test(text);
  return `${local ? "http" : "https"}://${text}`;
}

export function socketUrl(server: string, userId: number, ticket: string): string {
  const origin = server.replace(/\/django$/, "").replace(/^http/, "ws");
  return `${origin}/ws/notifications/${userId}/?ticket=${encodeURIComponent(ticket)}`;
}

export function createApi(store: Store, fetcher: typeof fetch, defaultServer: string) {
  let renewal: Promise<boolean> | null = null;

  const server = async () => (await store.get("server")) ?? defaultServer;

  const saveTokens = async ({ access, refresh }: { access: string; refresh: string }) => {
    await store.set("access", access);
    await store.set("refresh", refresh);
  };
  const forgetTokens = async () => {
    await store.set("access", null);
    await store.set("refresh", null);
  };

  async function send(method: string, path: string, body: unknown, token: string | null) {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const isForm = body instanceof FormData;
    if (body !== undefined && !isForm) headers["Content-Type"] = "application/json"; // a form writes its own
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TIMEOUT);
    let status: number, ok: boolean, text: string;
    try {
      const response = await fetcher((await server()) + path, {
        method, headers, credentials: "omit", signal: abort.signal,
        body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      });
      ({ status, ok } = response);
      text = await response.text();
    } catch {
      throw new ApiError(0);
    } finally {
      clearTimeout(timer);
    }
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      // an error page
    }
    if (!ok) throw new ApiError(status, data);
    return data;
  }

  // Shared by concurrent requests, because a refresh token can only be used once.
  function renew(): Promise<boolean> {
    renewal ??= (async () => {
      const refresh = await store.get("refresh");
      if (!refresh) return false;
      try {
        await saveTokens(await send("POST", "/api/token/refresh/", { refresh }, null));
        return true;
      } catch (error) {
        if ((error as ApiError).status !== 401) throw error; // not a refusal: try again later
        await forgetTokens();
        api.onSessionEnd();
        return false;
      }
    })().finally(() => {
      renewal = null;
    });
    return renewal;
  }

  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = await store.get("access");
    try {
      return await send(method, path, body, token);
    } catch (error) {
      if ((error as ApiError).status !== 401 || !token) throw error;
      // another request may have renewed the session meanwhile
      const current = await store.get("access");
      if (current === token && !(await renew())) throw error;
      return send(method, path, body, await store.get("access"));
    }
  }

  const api = {
    onSessionEnd: () => {},
    server,
    setServer: async (typed: string) => {
      await forgetTokens();
      await store.set("server", typed.trim() ? normalizeServer(typed) : null);
    },
    get: <T>(path: string) => request<T>("GET", path),
    post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
    patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
    delete: (path: string) => request<null>("DELETE", path),

    hasSession: async () => Boolean(await store.get("refresh")),
    login: async (email: string, password: string) => {
      await saveTokens(await send("POST", "/api/login/", { email, password }, null));
    },
    demoRoles: async (): Promise<string[]> => (await send("GET", "/api/demo-login/", undefined, null)).roles,
    enterDemo: async (role: string) => {
      await saveTokens(await send("POST", "/api/demo-login/", { role, tokens: true }, null));
    },
    logout: async () => {
      const refresh = await store.get("refresh");
      await forgetTokens();
      await send("POST", "/api/logout/", { refresh }, null).catch(() => {}); // logged out here in any case
    },
  };
  return api;
}
