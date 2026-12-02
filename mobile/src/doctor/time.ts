import type { TKey } from '../i18n';

/** "5 min ago" as a translation key and a number. An unreadable or future time is "just now", never a made-up age. */
export function agoParts(iso: string, now: number = Date.now()): { key: TKey; n: number } {
  const then = Date.parse(iso);
  if (!Number.isFinite(then) || then > now) return { key: 'doctorUi.agoNow', n: 0 };
  const min = Math.floor((now - then) / 60000);
  if (min < 1) return { key: 'doctorUi.agoNow', n: 0 };
  if (min < 60) return { key: 'doctorUi.agoMin', n: min };
  if (min < 1440) return { key: 'doctorUi.agoHour', n: Math.floor(min / 60) };
  return { key: 'doctorUi.agoDay', n: Math.floor(min / 1440) };
}

/** A time of day (HH:MM, local) and a day key, for chat bubbles and date separators. */
export function clock(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
export function dayKey(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
