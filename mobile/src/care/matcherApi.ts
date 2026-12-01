import type { ApiClient } from '../storage/apiClient';
import { CareError, careError } from './careError';
import type { ChatLang } from './chatApi';
import { hasForbiddenField, int, isObj, onlyKeys, str } from './strict';

/**
 * What the server proposes for a patient's own words. It is NOT an answer: nothing here may be stored or sent as one.
 * Only confirm() with the patient's tap turns it into an answer on the server.
 */
export interface MatchProposal {
  matchId: number; optionId: string | null; confidence: number; needsConfirm: true; redFlagHit: boolean;
  result: 'matched' | 'unknown'; escalated: boolean; openedQuestionIds: string[]; message: string | null;
  /** The words were never read for an answer (DEC-7): nothing may be saved, not even "unknown". */
  couldNotRun: boolean;
}
export interface MatchConfirmation { status: string; optionId: string | null; gate: { verdict: 'RED_FLAG' | 'SAFE' | 'CLARIFY'; level: string | null }; escalated: boolean }

function invalid(): never { throw new CareError('The server answer was not in the expected form, so it is not used.', 'shape'); }

export function parseMatch(v: unknown): MatchProposal {
  // `confidence` is the matcher's own number about the patient's words, not a ranking; the generic ranking check must not reject it.
  if (!isObj(v) || hasForbiddenField(v, 0, ['confidence'])
    || !onlyKeys(v, ['match_id', 'option_id', 'confidence', 'needs_confirm', 'red_flag_hit', 'result', 'escalated'], ['opened_question_ids', 'message', 'could_not_run'])) invalid();
  const ids = v.opened_question_ids ?? [];
  if (!int(v.match_id) || !(v.option_id === null || str(v.option_id)) || typeof v.confidence !== 'number' || typeof v.needs_confirm !== 'boolean'
    || typeof v.red_flag_hit !== 'boolean' || !['matched', 'unknown'].includes(v.result as string) || typeof v.escalated !== 'boolean'
    || !Array.isArray(ids) || !ids.every(str) || !(v.message === undefined || v.message === null || str(v.message))
    || !(v.could_not_run === undefined || typeof v.could_not_run === 'boolean')) invalid();
  if (v.result === 'unknown' && v.option_id !== null) invalid();
  return { matchId: v.match_id, optionId: v.option_id as string | null, confidence: v.confidence,
    // Always a proposal: even needs_confirm=false is shown as "Did you mean...?" on the phone.
    needsConfirm: true, redFlagHit: v.red_flag_hit, result: v.result as MatchProposal['result'],
    escalated: v.escalated, openedQuestionIds: ids as string[], message: (v.message as string | null | undefined) ?? null,
    couldNotRun: v.could_not_run === true };
}

export function parseConfirmation(v: unknown): MatchConfirmation {
  if (!isObj(v) || hasForbiddenField(v) || !onlyKeys(v, ['status', 'option_id', 'gate', 'escalated'])) invalid();
  const gate = v.gate;
  if (!str(v.status) || !(v.option_id === null || str(v.option_id)) || typeof v.escalated !== 'boolean' || !isObj(gate)
    || !onlyKeys(gate, ['verdict', 'level']) || !['RED_FLAG', 'SAFE', 'CLARIFY'].includes(gate.verdict as string)
    || !(gate.level === null || str(gate.level))) invalid();
  return { status: v.status as string, optionId: v.option_id as string | null, gate: gate as MatchConfirmation['gate'], escalated: v.escalated as boolean };
}

/** Ask the server which option the patient's words mean. Returns a proposal only; never an answer. The text is never logged. */
export async function match(api: ApiClient,
  req: { intake_id: string; question_id: string; text: string; lang: ChatLang; region?: string; report_unavailable?: boolean }): Promise<MatchProposal> {
  try { return parseMatch(await api.call('POST', '/answers/match', req)); } catch (e) { throw careError(e); }
}

/** The only step that creates an answer: the patient's tap on "Yes" (confirmed) or on a corrected option (final_option_id). */
export async function confirm(api: ApiClient, matchId: number, body: { confirmed: boolean; final_option_id?: string }): Promise<MatchConfirmation> {
  if (!int(matchId) || matchId <= 0) throw new CareError('Bad match.', 'invalid');
  try { return parseConfirmation(await api.call('POST', `/answers/match/${matchId}/confirm`, body)); } catch (e) { throw careError(e); }
}
