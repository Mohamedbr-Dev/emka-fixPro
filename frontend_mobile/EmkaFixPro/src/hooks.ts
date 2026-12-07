import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import api from "./client";
import type { Problem } from "./types";

// Loads each time the screen is shown, and on pull to refresh.
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const loader = useRef(load);
  loader.current = load;
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const call = ++latest.current;
    try {
      const result = await loader.current();
      if (call !== latest.current) return; // a later call has the last word
      setData(result);
      setFailed(false);
    } catch {
      if (call === latest.current) setFailed(true);
    }
  }, []);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  const refresh = async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  };
  return { data, setData, failed, refreshing, reload, refresh };
}

const POLL_MS = 2000;
const running = (p: Problem) => p.ai_status === "pending" || p.ai_technician_status === "pending";

// A problem, kept up to date while an analysis is running.
export function useProblem(id: number | null) {
  const [problem, setProblem] = useState<Problem | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (id === null) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      let again = true;
      try {
        const data = await api.get<Problem>(`/problemes/${id}/`);
        if (cancelled) return;
        setProblem(data);
        setFailed(false);
        again = running(data);
      } catch {
        if (cancelled) return;
        setFailed(true);
      }
      if (again) timer = setTimeout(load, POLL_MS);
    };
    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id, version]);

  return { problem: problem?.id === id ? problem : null, setProblem, failed, reload: () => setVersion((v) => v + 1) };
}

// True when `waiting` has lasted long enough to deserve an explanation.
export function useSlow(waiting: boolean, ms = 3500) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), ms);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [waiting, ms]);
  return slow;
}
