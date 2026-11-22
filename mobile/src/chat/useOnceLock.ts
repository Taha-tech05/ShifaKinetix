import { useCallback, useRef } from 'react';

/** Returns a function that is true the first time it is called and false afterwards: a double tap answers once. */
export function useOnceLock(): () => boolean {
  const used = useRef(false);
  return useCallback(() => {
    if (used.current) return false;
    used.current = true;
    return true;
  }, []);
}

/** Same, but it can be armed again (the "Change" control of an answered question). */
export function useResettableLock(): { take: () => boolean; reset: () => void } {
  const used = useRef(false);
  const take = useCallback(() => {
    if (used.current) return false;
    used.current = true;
    return true;
  }, []);
  const reset = useCallback(() => {
    used.current = false;
  }, []);
  return { take, reset };
}
