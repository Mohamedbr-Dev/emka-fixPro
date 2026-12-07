import { ApiError, createApi, normalizeServer, socketUrl } from "../src/api";

const memory = () => {
  const data: Record<string, string> = {};
  return {
    data,
    get: async (key: string) => data[key] ?? null,
    set: async (key: string, value: string | null) => {
      if (value === null) delete data[key];
      else data[key] = value;
    },
  };
};

const answer = (status: number, body: unknown = {}) =>
  ({ status, ok: status < 400, text: async () => (body === undefined ? "" : JSON.stringify(body)) }) as Response;

type Call = [string, RequestInit];

function setup(...answers: (Response | Error)[]) {
  const store = memory();
  const calls: Call[] = [];
  const fetchMock = jest.fn(async (url: string, init: RequestInit) => {
    calls.push([url, init]);
    const next = answers.shift();
    if (!next) throw new Error("unexpected request " + url);
    if (next instanceof Error) throw next;
    return next;
  });
  const api = createApi(store, fetchMock as unknown as typeof fetch, "https://api.test/django");
  return { api, store, calls, fetchMock };
}
const auth = (call: Call) => (call[1].headers as Record<string, string>).Authorization;

describe("normalizeServer", () => {
  it.each([
    ["https://a.test/", "https://a.test"],
    ["  a.test ", "https://a.test"],
    ["http://192.168.1.18/django/", "http://192.168.1.18/django"],
    ["192.168.1.18/django", "http://192.168.1.18/django"],
    ["localhost:8000", "http://localhost:8000"],
  ])("%s -> %s", (typed, expected) => expect(normalizeServer(typed)).toBe(expected));
});

describe("socketUrl", () => {
  it("leaves the API prefix out, where nginx has the socket at the root", () => {
    expect(socketUrl("http://192.168.1.18/django", 7, "a:b")).toBe("ws://192.168.1.18/ws/notifications/7/?ticket=a%3Ab");
  });
  it("is encrypted when the API is", () => {
    expect(socketUrl("https://a.test", 7, "t")).toBe("wss://a.test/ws/notifications/7/?ticket=t");
  });
});

describe("requests", () => {
  it("sends the access token and never cookies", async () => {
    const { api, calls } = setup(answer(200, { access: "A", refresh: "R" }), answer(200, [1]));
    await api.login("me@test.com", "pw");
    expect(await api.get("/machines/")).toEqual([1]);
    expect(calls[1][0]).toBe("https://api.test/django/machines/");
    expect(auth(calls[1])).toBe("Bearer A");
    expect(calls.every(([, init]) => init.credentials === "omit")).toBe(true);
  });

  it("does not send an old token when logging in", async () => {
    const { api, store, calls } = setup(answer(200, { access: "B", refresh: "R2" }));
    await store.set("access", "A");
    await api.login("me@test.com", "pw");
    expect(auth(calls[0])).toBeUndefined();
  });

  it("renews the session once for several requests, then sends them again", async () => {
    const { api, store, calls } = setup(
      answer(401), answer(401), answer(200, { access: "A2", refresh: "R2" }), answer(200, "x"), answer(200, "y"));
    await store.set("access", "A1");
    await store.set("refresh", "R1");
    expect(await Promise.all([api.get("/a/"), api.get("/b/")])).toEqual(["x", "y"]);
    expect(calls.filter(([url]) => url.endsWith("/api/token/refresh/"))).toHaveLength(1);
    expect(store.data).toEqual({ access: "A2", refresh: "R2" });
    expect(auth(calls[4])).toBe("Bearer A2");
  });

  it("ends the session when it cannot be renewed", async () => {
    const { api, store } = setup(answer(401), answer(401));
    await store.set("access", "A1");
    await store.set("refresh", "R1");
    const ended = jest.fn();
    api.onSessionEnd = ended;
    await expect(api.get("/a/")).rejects.toMatchObject({ status: 401 });
    expect(ended).toHaveBeenCalledTimes(1);
    expect(store.data).toEqual({});
  });

  it("keeps the session when the network fails during the renewal", async () => {
    const { api, store } = setup(answer(401), new TypeError("Network request failed"));
    await store.set("access", "A1");
    await store.set("refresh", "R1");
    const ended = jest.fn();
    api.onSessionEnd = ended;
    await expect(api.get("/a/")).rejects.toMatchObject({ status: 0 });
    expect(ended).not.toHaveBeenCalled();
    expect(store.data.refresh).toBe("R1");
  });

  it("reports the refusal with its data", async () => {
    const { api } = setup(answer(400, { quantite: ["no"] }));
    const error = await api.post("/x/", {}).catch((e) => e as ApiError) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
    expect(error.data).toEqual({ quantite: ["no"] });
  });

  it("accepts an empty answer and one that is not JSON", async () => {
    const { api } = setup({ status: 204, ok: true, text: async () => "" } as Response,
      { status: 502, ok: false, text: async () => "<html>" } as Response);
    expect(await api.post("/x/", {})).toBeNull();
    await expect(api.get("/x/")).rejects.toMatchObject({ status: 502, data: null });
  });

  it("lets the platform write the header of a form with files", async () => {
    const { api, calls } = setup(answer(201, {}));
    await api.post("/x/", new FormData());
    expect((calls[0][1].headers as Record<string, string>)["Content-Type"]).toBeUndefined();
    expect(calls[0][1].body).toBeInstanceOf(FormData);
  });

  it("logs out locally even when the server is away", async () => {
    const { api, store, calls } = setup(new TypeError("down"));
    await store.set("access", "A1");
    await store.set("refresh", "R1");
    await api.logout();
    expect(JSON.parse(calls[0][1].body as string)).toEqual({ refresh: "R1" });
    expect(store.data).toEqual({});
  });

  it("asks for tokens when entering the demo", async () => {
    const { api, store, calls } = setup(answer(200, { role: "Technicien", access: "A", refresh: "R" }));
    await api.enterDemo("Technicien");
    expect(JSON.parse(calls[0][1].body as string)).toEqual({ role: "Technicien", tokens: true });
    expect(store.data).toEqual({ access: "A", refresh: "R" });
  });

  it("forgets the session when the server changes", async () => {
    const { api, store, calls } = setup(answer(200, []));
    await store.set("access", "A1");
    await store.set("refresh", "R1");
    await api.setServer("other.test");
    await api.get("/a/");
    expect(calls[0][0]).toBe("https://other.test/a/");
    expect(auth(calls[0])).toBeUndefined();
    expect(store.data).toEqual({ server: "https://other.test" });
  });

  it("deletes with the access token", async () => {
    const { api, calls } = setup(answer(200, { access: "A", refresh: "R" }), answer(204, undefined));
    await api.login("me@test.com", "pw");
    await api.delete("/users/7/");
    expect(calls[1][0]).toBe("https://api.test/django/users/7/");
    expect(calls[1][1].method).toBe("DELETE");
    expect(auth(calls[1])).toBe("Bearer A");
  });
});
