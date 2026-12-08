// Sends saved answers in the background. The on-screen upload notice was removed by Taha (2026-12-08); the privacy text still says it.
import { useEffect } from 'react';
import { useSession } from '../store/session';
import { pumpEarlyUpload } from './earlyUpload';

/** Mounted once at the root: after each saved answer, sends what is saved in the background (never blocks the questions). */
export function EarlyUploadPump() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = useSession.subscribe((next, previous) => {
      if (next.answers === previous.answers) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void pumpEarlyUpload(); }, 800);
    });
    return () => { unsubscribe(); if (timer) clearTimeout(timer); };
  }, []);
  return null;
}
