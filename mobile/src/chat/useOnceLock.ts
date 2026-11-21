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
