// POST /intakes/{id}/check-in (docs/server-api.md "Follow-up check-in"). Checked strictly. The phone never sends a free-text note:
// typed words go only to the matcher or the chat route (CLAUDE.md section 3).
import { bankFor } from '../gate/evaluate';
import type { Level, Question, SafetyAnswer } from '../gate/evaluate';
import type { ApiClient } from '../storage/apiClient';
import { careError, CareError } from './careError';
import type { ThreadStatus } from './chatApi';
import { hasForbiddenField, isObj, onlyKeys, str } from './strict';

/** The questions asked again at a check-in: the always-asked hard stops of the assessment's own bank (the server's rule too). */
export function checkInQuestions(region: string): Question[] {
  return (bankFor(region)?.questions ?? []).filter((q) => q.tier === 'hardStop' && q.required);
}

export const HOW_NOW = ['better', 'same', 'worse'] as const;
export type HowNow = (typeof HOW_NOW)[number];

export interface CheckInReply {
  status: 'stored' | 'duplicate';
  checkInId: string;
  gate: { verdict: 'RED_FLAG' | 'SAFE' | 'CLARIFY'; level: Level | null };
  escalated: boolean;
  threadStatus: ThreadStatus;
  /** The server's fixed sentence (English). The phone shows its own translated text instead. */
  message: string;
  /** Always-asked questions this check-in did not answer. */
  askAgain: string[];
}

function invalid(): never { throw new CareError('The server answer was not in the expected form, so it is not used.', 'shape'); }

export function parseCheckIn(v: unknown, checkInId: string): CheckInReply {
  if (!isObj(v) || hasForbiddenField(v) || !onlyKeys(v, ['status', 'checkInId', 'gate', 'escalated', 'threadStatus', 'message', 'askAgain'])) invalid();
  const gate = v.gate;
  if (!['stored', 'duplicate'].includes(v.status as string) || v.checkInId !== checkInId || typeof v.escalated !== 'boolean'
    || !['open', 'escalated', 'doctor_replied'].includes(v.threadStatus as string) || !str(v.message)
    || !Array.isArray(v.askAgain) || !v.askAgain.every(str)
    || !isObj(gate) || !onlyKeys(gate, ['verdict', 'level']) || !['RED_FLAG', 'SAFE', 'CLARIFY'].includes(gate.verdict as string)
    || !(gate.level === null || ['EMERGENCY', 'URGENT', 'SOON', 'ROUTINE'].includes(gate.level as string))) invalid();
  return v as unknown as CheckInReply;
}

/** Sends one check-in. The same `checkInId` may be sent again: the server stores it once. */
export async function sendCheckIn(api: ApiClient, intakeId: string, checkInId: string, status: HowNow, answers: SafetyAnswer[]): Promise<CheckInReply> {
  try {
    return parseCheckIn(await api.call('POST', `/intakes/${encodeURIComponent(intakeId)}/check-in`, { checkInId, status, answers }), checkInId);
  } catch (e) { throw careError(e); }
}
