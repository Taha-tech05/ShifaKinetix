import { useCallback, useEffect, useRef } from 'react';

/** Runs a function after ms (at once when ms is 0). A pending call is cancelled when the component goes away. */
export function useDelay(): (fn: () => void, ms: number) => void {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return useCallback((fn: () => void, ms: number) => {
    if (ms === 0) fn();
    else timer.current = setTimeout(fn, ms);
  }, []);
}
