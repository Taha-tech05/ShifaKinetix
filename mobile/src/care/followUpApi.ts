// Scheduled follow-up check-ins (docs/server-api.md). Checked strictly: a shape this phone does not know is not shown.
// This only says WHEN a check-in is due; the check-in itself is checkInApi.ts and the same fixed safety questions.
import type { ApiClient } from '../storage/apiClient';
import { CareError, careError } from './careError';
import { hasForbiddenField, int, isObj, onlyKeys, str } from './strict';

export const FOLLOW_UP_HOURS = [24, 48, 72] as const;
export type FollowUpHours = (typeof FOLLOW_UP_HOURS)[number];

export type HowNow = 'better' | 'same' | 'worse';
export type GateVerdict = 'SAFE' | 'RED_FLAG' | 'CLARIFY';

const STATUSES: HowNow[] = ['better', 'same', 'worse'];
const VERDICTS: GateVerdict[] = ['SAFE', 'RED_FLAG', 'CLARIFY'];

export interface LastCheckIn {
  checkInId: string;
  status: HowNow;
  gateVerdict: GateVerdict;
  at: string;
}

export interface CheckInRecord extends LastCheckIn {
  id: number;
  note: string;
}

export interface FollowUpState {
  intakeId: string;
  scheduled: boolean;
  due: boolean;
  dueAt: string | null;
  hours: number | null;
  completedAt: string | null;
  lastCheckIn: LastCheckIn | null;
}

function invalid(): never { throw new CareError('The server answer was not in the expected form, so it is not shown.', 'shape'); }

function lastCheckIn(v: unknown): LastCheckIn {
  if (!isObj(v) || hasForbiddenField(v) || !onlyKeys(v, ['checkInId', 'status', 'gateVerdict', 'at'])
    || !str(v.checkInId) || !STATUSES.includes(v.status as HowNow) || !VERDICTS.includes(v.gateVerdict as GateVerdict)
    || !str(v.at)) invalid();
  return v as unknown as LastCheckIn;
}

export function parseFollowUpState(v: unknown): FollowUpState {
  if (!isObj(v) || hasForbiddenField(v)
    || !onlyKeys(v, ['intakeId', 'scheduled', 'due', 'dueAt', 'hours', 'completedAt', 'lastCheckIn'])) invalid();
  if (!str(v.intakeId) || typeof v.scheduled !== 'boolean' || typeof v.due !== 'boolean'
    || !(v.dueAt === null || str(v.dueAt)) || !(v.hours === null || (int(v.hours) && v.hours >= 0))
    || !(v.completedAt === null || str(v.completedAt)) || !(v.lastCheckIn === null || isObj(v.lastCheckIn))) invalid();
  return { ...(v as unknown as FollowUpState), lastCheckIn: v.lastCheckIn === null ? null : lastCheckIn(v.lastCheckIn) };
}

export function parseFollowUpSummary(v: unknown): FollowUpState[] {
  if (!isObj(v) || hasForbiddenField(v) || !onlyKeys(v, ['followUps']) || !Array.isArray(v.followUps)) invalid();
  return v.followUps.map(parseFollowUpState);
}

export function parseCheckIns(v: unknown): CheckInRecord[] {
  if (!isObj(v) || hasForbiddenField(v) || !onlyKeys(v, ['intakeId', 'checkIns']) || !str(v.intakeId)
    || !Array.isArray(v.checkIns)) invalid();
  return v.checkIns.map((r) => {
    if (!isObj(r) || hasForbiddenField(r) || !onlyKeys(r, ['id', 'checkInId', 'status', 'note', 'gateVerdict', 'at'])
      || !int(r.id) || !str(r.checkInId) || !STATUSES.includes(r.status as HowNow) || !str(r.note)
      || !VERDICTS.includes(r.gateVerdict as GateVerdict) || !str(r.at)) invalid();
    return { id: r.id, checkInId: r.checkInId, status: r.status as HowNow, note: r.note,
      gateVerdict: r.gateVerdict as GateVerdict, at: r.at };
  });
}

/** A check-in is a concern when it says "worse" or the gate did not say SAFE. */
export function isConcern(state: FollowUpState): boolean {
  const last = state.lastCheckIn;
  return !!last && (last.status === 'worse' || last.gateVerdict !== 'SAFE');
}

export async function getFollowUp(api: ApiClient, intakeId: string): Promise<FollowUpState> {
  try { return parseFollowUpState(await api.call('GET', `/intakes/${encodeURIComponent(intakeId)}/follow-up`)); }
  catch (e) { throw careError(e); }
}

export async function listFollowUpSummary(api: ApiClient): Promise<FollowUpState[]> {
  try { return parseFollowUpSummary(await api.call('GET', '/follow-ups/summary')); }
  catch (e) { throw careError(e); }
}

export async function listCheckIns(api: ApiClient, intakeId: string): Promise<CheckInRecord[]> {
  try { return parseCheckIns(await api.call('GET', `/intakes/${encodeURIComponent(intakeId)}/check-ins`)); }
  catch (e) { throw careError(e); }
}

/** Doctor only. 24, 48 or 72 hours; the server refuses anything else. */
export async function scheduleFollowUp(api: ApiClient, intakeId: string, hours: FollowUpHours): Promise<FollowUpState> {
  try { return parseFollowUpState(await api.call('POST', `/doctor/threads/${encodeURIComponent(intakeId)}/follow-up`, { hours })); }
  catch (e) { throw careError(e); }
}
