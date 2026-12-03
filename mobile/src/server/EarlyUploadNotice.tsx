// The patient is told, BEFORE the assessment starts, that unfinished answers are uploaded (Taha's decision on DEC-3, 2026-12-02).
// Early upload's `start` is called only after this was on screen. Shown only when automatic upload is on.
import { useEffect } from 'react';
import { AppText } from '../components/AppText';
import { useT } from '../store/settings';
import { useTheme } from '../ui/ThemeProvider';
import { useSession } from '../store/session';
import { autoUploadEnabled } from './defaults';
import { pumpEarlyUpload } from './earlyUpload';

export function EarlyUploadNotice() {
  const t = useT();
  const { colors } = useTheme();
  if (!autoUploadEnabled()) return null;
  return <AppText variant="secondary" color={colors.muted} accessibilityRole="text">{t('earlyUpload.notice')}</AppText>;
}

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
