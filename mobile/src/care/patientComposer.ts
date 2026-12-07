// The rules for the patient's message box in the doctor thread (T21, DEC-9). Presentation and safety only: the box never changes a
// gate result, and free text is never safety evidence. Kept pure so the rules can be tested without a screen.
import type { TKey } from '../i18n';
import { canCheckLang, canCheckTyped } from '../description/localDetector';
import type { ChatLang, DoctorMessaging, ThreadStatus } from './chatApi';

/** About 1,000 characters (DEC-9): the server's wider limit is not the phone's promise. */
export const COMPOSER_MAX = 1000;
/** 429 retries with backoff, never a tight loop (DEC-9). After these, the message stays on screen and is not sent. */
export const RETRY_MS = [30_000, 60_000, 120_000];

export type ComposerDecision = { show: false } | { show: true; offReason: TKey | null };

export const canUseComposer = (d: ComposerDecision): d is { show: true; offReason: TKey | null } => d.show;

/**
 * The box appears only inside a doctor thread (escalated or answered), never on the urgent takeover screen or at EMERGENCY.
 * It stays off when warning signs in the patient's words cannot be checked for the region and language, and when the server
 * says this case has no doctor thread yet.
 */
export function composerDecision(input: {
  urgent: boolean; status: ThreadStatus | null; level: string | null;
  region: string | null; lang: ChatLang; server: DoctorMessaging | null;
  /** The server says a doctor has replied (a case sent while safe keeps its thread open, so the status alone would hide the box). */
  doctorReplied?: boolean;
}): ComposerDecision {
  const { urgent, status, level, region, lang, server, doctorReplied = false } = input;
  if (urgent || level === 'EMERGENCY') return { show: false };
  if (status !== 'escalated' && status !== 'doctor_replied' && !doctorReplied) return { show: false };
  if (!region) return { show: true, offReason: 'care.composerOffRegion' };
  if (!canCheckTyped(region)) return { show: true, offReason: 'care.composerOffRegion' };
  if (!canCheckLang(region, lang)) return { show: true, offReason: 'care.composerOffLanguage' };
  if (server && !server.canSend) {
    return { show: true, offReason: server.reason === 'case_not_sent' ? 'care.composerOffNotSent' : 'care.composerOffRegion' };
  }
  return { show: true, offReason: null };
}

export function nextRetryMs(attempt: number): number {
  return RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)];
}

export function shouldKeepRetrying(attempt: number): boolean {
  return attempt < RETRY_MS.length;
}

/** A stable id for retries: 1 to 100 letters, digits, `_` or `-`, as the server requires. Never carries the words. */
export function newClientMessageId(now = Date.now(), random = Math.random()): string {
  return `msg-${now.toString(36)}-${random.toString(36).slice(2, 10)}`;
}
