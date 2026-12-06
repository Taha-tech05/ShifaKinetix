// Which doctor conversations have a reply the patient has not opened yet. Presentation only: it marks a My Care card and the My Care
// tab, and is cleared when the patient opens that conversation. It never shows or changes a reply, and it decides nothing clinical.
// It uses the existing chat page (`lastDoctorMessageId`), read on the same polling as the thread; no push notifications.
import { useEffect } from 'react';
import { create } from 'zustand';
import type { ApiClient } from '../storage/apiClient';
import { listIntakes } from '../server/intakeList';
import { getChat } from './chatApi';

const SEEN_KEY = 'shifa.care.seenDoctorReplies';
/** The same pace as an open thread's polling (MyCareThread POLL_MS). */
const POLL_MS = 15000;

interface ReplyState {
  /** The newest approved doctor message id per assessment, as the server last said. */
  latest: Record<string, number>;
  /** The newest doctor message id per assessment that the patient has opened. */
  seen: Record<string, number>;
  noteLatest: (intakeId: string, id: number | null) => void;
  markSeen: (intakeId: string, id: number | null) => void;
  /** Another account: what was listed for the last one is forgotten (what was opened stays opened). */
  clearLatest: () => void;
}

/** The phone's small key-value store, when there is one (not in tests): what was opened survives a restart. Failures are ignored. */
async function kv(): Promise<{ getItemAsync: (k: string) => Promise<string | null>; setItemAsync: (k: string, v: string) => Promise<void> } | null> {
  try { return (await import('expo-sqlite/kv-store')).default; } catch { return null; }
}

export const useReplyWatch = create<ReplyState>((set, get) => ({
  latest: {},
  seen: {},
  noteLatest: (intakeId, id) => {
    if (id === null || get().latest[intakeId] === id) return;
    set((s) => ({ latest: { ...s.latest, [intakeId]: id } }));
  },
  markSeen: (intakeId, id) => {
    if (id === null || (get().seen[intakeId] ?? 0) >= id) return;
    set((s) => ({ seen: { ...s.seen, [intakeId]: id } }));
    const seen = get().seen;
    void kv().then((s) => s?.setItemAsync(SEEN_KEY, JSON.stringify(seen))).catch(() => undefined);
  },
  clearLatest: () => set({ latest: {} }),
}));

let hydrated = false;
/** Reads what was opened before a restart, once. Never lowers what this session already marked as opened. */
export async function hydrateSeen(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  try {
    const raw = await (await kv())?.getItemAsync(SEEN_KEY);
    if (!raw) return;
    const stored = JSON.parse(raw) as unknown;
    if (!stored || typeof stored !== 'object') return;
    const merged: Record<string, number> = { ...useReplyWatch.getState().seen };
    for (const [k, v] of Object.entries(stored as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > (merged[k] ?? 0)) merged[k] = v;
    }
    useReplyWatch.setState({ seen: merged });
  } catch { /* nothing stored, or unreadable: every reply simply counts as new */ }
}

/** True when a doctor message newer than the last one opened has arrived on this assessment. */
export function hasNewReply(s: Pick<ReplyState, 'latest' | 'seen'>, intakeId: string): boolean {
  const latest = s.latest[intakeId];
  return latest !== undefined && latest > (s.seen[intakeId] ?? 0);
}

export function anyNewReply(s: Pick<ReplyState, 'latest' | 'seen'>): boolean {
  return Object.keys(s.latest).some((id) => hasNewReply(s, id));
}

/** Asks the server for the newest doctor message of each assessment that has a conversation. A failure leaves the marks as they were. */
export async function checkReplies(api: ApiClient, intakeIds: readonly string[]): Promise<void> {
  await hydrateSeen();
  await Promise.all(intakeIds.map(async (id) => {
    try {
      const page = await getChat(api, id, { limit: 1 });
      useReplyWatch.getState().noteLatest(id, page.lastDoctorMessageId);
    } catch { /* this one is checked again on the next tick */ }
  }));
}

/**
 * Polls, while mounted and connected as a patient, for new doctor replies on the patient's assessments (only those with a conversation;
 * for the shared demo account only the ones saved on this phone). Used by the tab bar, so the My Care tab and cards are marked.
 */
export function useReplyPolling(api: ApiClient | null, filter?: (intakeId: string) => Promise<boolean>, pollMs = POLL_MS): void {
  useEffect(() => {
    useReplyWatch.getState().clearLatest();
    if (!api) return;
    let live = true;
    let running = false;
    const tick = async () => {
      if (running) return;
      running = true;
      try {
        const { intakes } = await listIntakes(api, 'patient');
        const withThread = intakes.filter((i) => i.threadStatus !== null).map((i) => i.intakeId);
        const mine = filter ? (await Promise.all(withThread.map(async (id) => ((await filter(id)) ? id : null)))).filter((id): id is string => id !== null) : withThread;
        if (live) await checkReplies(api, mine);
      } catch { /* offline or refused: tried again on the next tick */ } finally { running = false; }
    };
    void tick();
    const timer = setInterval(() => { void tick(); }, pollMs);
    return () => { live = false; clearInterval(timer); };
  }, [api, filter, pollMs]);
}
