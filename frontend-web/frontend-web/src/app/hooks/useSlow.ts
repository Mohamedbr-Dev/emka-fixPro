import { useEffect, useState } from "react";

// True when `waiting` has lasted long enough to deserve an explanation.
export default function useSlow(waiting: boolean, ms = 3500) {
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
