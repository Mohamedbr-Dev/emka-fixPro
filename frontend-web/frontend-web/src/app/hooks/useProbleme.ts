import { useCallback, useEffect, useState } from "react";
import problemeService, { Probleme } from "../services/problemeService";

const POLL_MS = 4000;

const isRunning = (p: Probleme | null) =>
  p?.ai_status === "pending" || p?.ai_technician_status === "pending";

// Loads a problem and keeps it up to date while an analysis is running.
export default function useProbleme(id: number | null | undefined) {
  const [probleme, setProbleme] = useState<Probleme | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!id) {
      setProbleme(null);
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    const load = async () => {
      let running = true; // a failed poll is retried
      try {
        const data = await problemeService.get(id);
        if (cancelled) return;
        setProbleme(data);
        setError(null);
        running = isRunning(data);
      } catch (err: any) {
        if (cancelled) return;
        setError(err);
        running = !err.response; // network error: retry; HTTP error: give up
      }
      if (running) timer = setTimeout(load, POLL_MS);
    };

    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id, version]);

  // Never show the previous problem while the next one is loading.
  return { probleme: probleme?.id === id ? probleme : null, error, refresh };
}
