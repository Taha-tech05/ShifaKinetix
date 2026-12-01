import type { GateOutput } from '../gate/evaluate';
import { validGate } from '../reports/validation';
import type { ApiClient } from '../storage/apiClient';
import { CareError, careError } from './careError';
import { hasForbiddenField, isObj, onlyKeys, str } from './strict';

/**
 * Sending a safe or unclear assessment to a doctor (docs/server-api.md, SD-3). "sent" is NOT "seen": nothing here may say that a
 * doctor has read it. A red flag is never "sent": the server answers 'escalated' and the phone shows its urgent screen.
 */
export type SendState = 'not_sent' | 'sent' | 'replied' | 'escalated';
const STATES: string[] = ['not_sent', 'sent', 'replied', 'escalated'];

export interface CaseSendState { intakeId: string; state: SendState; sentAt: string | null; repliedAt: string | null }
export interface CaseSendResult extends CaseSendState {
  gate: { verdict: GateOutput['verdict']; level: NonNullable<GateOutput['level']> | null };
}

const STATE_KEYS = ['intakeId', 'state', 'sentAt', 'repliedAt'];
function invalid(): never { throw new CareError('The server answer was not in the expected form, so it is not used.', 'shape'); }
const when = (v: unknown) => v === null || str(v);

function stateFields(v: Record<string, unknown>, intakeId: string): CaseSendState {
  if (v.intakeId !== intakeId || !STATES.includes(v.state as string) || !when(v.sentAt) || !when(v.repliedAt)) invalid();
  return { intakeId, state: v.state as SendState, sentAt: v.sentAt as string | null, repliedAt: v.repliedAt as string | null };
}

export function parseSendState(v: unknown, intakeId: string): CaseSendState {
  if (!isObj(v) || hasForbiddenField(v) || !onlyKeys(v, STATE_KEYS)) invalid();
  return stateFields(v, intakeId);
}

export function parseSendResult(v: unknown, intakeId: string): CaseSendResult {
  if (!isObj(v) || hasForbiddenField(v) || !onlyKeys(v, [...STATE_KEYS, 'gate', 'message'])) invalid();
  const { gate, message } = v;
  // the verdict and level are checked like every other server gate result: SAFE comes with SOON or ROUTINE
  if (!isObj(gate) || !onlyKeys(gate, ['verdict', 'level']) || !validGate({ ...gate, firedRules: [] }) || !(message === null || str(message))) invalid();
  const state = stateFields(v, intakeId);
  // a red flag that is reported as sent contradicts the contract: nothing about it is used
  if (gate.verdict === 'RED_FLAG' && state.state !== 'escalated') invalid();
  return { ...state, gate: gate as CaseSendResult['gate'] };
}

const path = (intakeId: string) => `/intakes/${encodeURIComponent(intakeId)}/send`;

export async function sendCase(api: ApiClient, intakeId: string): Promise<CaseSendResult> {
  try { return parseSendResult(await api.call('POST', path(intakeId)), intakeId); } catch (e) { throw careError(e); }
}

export async function getSendState(api: ApiClient, intakeId: string): Promise<CaseSendState> {
  try { return parseSendState(await api.call('GET', path(intakeId)), intakeId); } catch (e) { throw careError(e); }
}
