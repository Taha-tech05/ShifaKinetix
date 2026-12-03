import type { AuditTrail } from '../reports/validation';

type Answer = Record<string, unknown>;
export interface AnswerChange { questionId: string; from: string; to: string; at: string; seq: number }

/** An answer as one word or number. Unknown is "unknown" (never false); a missing value is "unknown" too. */
export function answerText(a: Answer): string {
  if (a.state === 'unknown') return 'unknown';
  const v = a.value;
  if (v === null || v === undefined) return 'unknown';
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
}

/** Every time a question's answer differs from the one before it (old -> new), in the order the server received them. */
export function answerChanges(history: AuditTrail['answerHistory']): AnswerChange[] {
  const last = new Map<string, string>();
  const out: AnswerChange[] = [];
  for (const h of [...history].sort((a, b) => a.seq - b.seq)) {
    const now = answerText(h.answer);
    const before = last.get(h.questionId);
    if (before !== undefined && before !== now) out.push({ questionId: h.questionId, from: before, to: now, at: h.receivedAt, seq: h.seq });
    last.set(h.questionId, now);
  }
  return out;
}

/** How many times the gate's verdict differs from the run before it. */
export function verdictChanges(runs: AuditTrail['gateRuns']): number {
  let n = 0;
  for (let i = 1; i < runs.length; i++) if (runs[i].verdict !== runs[i - 1].verdict) n++;
  return n;
}

export interface Snapshot { seq: number; at: string; movements: number; answers: number; narrowing: number }
/** Each context snapshot the patient's phone sent: how many movements, app answers and narrowing steps it held. */
export function snapshots(history: AuditTrail['contextHistory']): Snapshot[] {
  const len = (v: unknown) => (Array.isArray(v) ? v.length : 0);
  return history.map((h) => ({ seq: h.seq, at: h.receivedAt, movements: len(h.context.movements), answers: len(h.context.appAnswers), narrowing: len(h.context.narrowingTrail) }));
}

export type AuditTab = 'gate' | 'answers' | 'snapshots' | 'views';
/** The tabs that have something to show. A tab with no entries is not offered, and nothing is made up for it. */
export function auditTabs(a: AuditTrail): AuditTab[] {
  const tabs: [AuditTab, number][] = [['gate', a.gateRuns.length], ['answers', answerChanges(a.answerHistory).length], ['snapshots', a.contextHistory.length], ['views', a.doctorActions.length]];
  return tabs.filter(([, n]) => n > 0).map(([k]) => k);
}
