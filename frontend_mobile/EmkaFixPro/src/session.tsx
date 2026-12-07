import { ReactNode, createContext, useCallback, useContext, useEffect, useState } from "react";
import api from "./client";
import type { ApiError } from "./api";
import type { User } from "./types";

interface Session {
  user: User | null;
  starting: boolean;
  unreachable: boolean; // logged in, but the server did not answer
  retry: () => void;
  login: (email: string, password: string) => Promise<void>;
  enterDemo: (role: string) => Promise<void>;
  logout: () => Promise<void>;
  reloadUser: () => Promise<void>; // after the person changed their profile
}

const SessionContext = createContext<Session>(null as unknown as Session);
export const useSession = () => useContext(SessionContext);

// Inside the app there is always somebody.
export const useUser = () => useSession().user as User;

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [starting, setStarting] = useState(true);
  const [unreachable, setUnreachable] = useState(false);

  const loadUser = async () => setUser((await api.get<{ user: User }>("/api/status/")).user);

  const start = useCallback(async () => {
    setStarting(true);
    setUnreachable(false);
    try {
      if (await api.hasSession()) await loadUser();
    } catch (error) {
      setUnreachable((error as ApiError).status !== 401);
    } finally {
      setStarting(false);
    }
  }, []);

  useEffect(() => {
    api.onSessionEnd = () => setUser(null);
    start();
  }, [start]);

  const open = async (enter: () => Promise<void>) => {
    await enter();
    await loadUser();
  };

  return (
    <SessionContext.Provider
      value={{
        user, starting, unreachable, retry: start,
        login: (email, password) => open(() => api.login(email.trim(), password)),
        enterDemo: (role) => open(() => api.enterDemo(role)),
        reloadUser: loadUser,
        logout: async () => {
          setUser(null);
          setUnreachable(false);
          await api.logout();
        },
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}
