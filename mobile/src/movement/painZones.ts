// "Where did you feel it?" (dev-only, UI-side). The location is NOT part of the agreed movement result (shared/formats.md, format 3) and is
// not sent to the gate, the store, the server or the report. It lives in memory only, until the answer format is agreed with Zaid and Saud.
// TODO: agree the location format, then move this into the answer model and both evaluators' tests.
import { PAIN_ZONE_STEP } from '../chat/config';
import type { Movement, PainZone } from './movements';

export interface PainZoneAnswer {
  /** "unknown" = Not sure. The zones are then empty because there is no answer, never because the patient said "nowhere". */
  state: 'answered' | 'unknown';
  zones: string[];
}

const answers = new Map<string, PainZoneAnswer>();

/** Does the zone step come after this feeling? Only for Pain, only with the dev flag on, only when the movement has zones in its data. */
export function shouldAskPainZones(m: Pick<Movement, 'pain_zones'>, feelIds: readonly string[], enabled: boolean = PAIN_ZONE_STEP): m is { pain_zones: PainZone[] } {
  return enabled && feelIds.includes('pain') && (m.pain_zones?.length ?? 0) > 0;
}

/** The answer for the chips picked. Nothing picked, or Not sure, is unknown: never an empty "no zone". */
export function painZoneAnswer(ids: readonly string[] | null): PainZoneAnswer {
  return ids && ids.length > 0 ? { state: 'answered', zones: [...ids] } : { state: 'unknown', zones: [] };
}

export function recordPainZones(movementId: string, answer: PainZoneAnswer): void {
  answers.set(movementId, answer);
}

export function painZonesOf(movementId: string): PainZoneAnswer | undefined {
  return answers.get(movementId);
}

/** For tests. */
export function clearPainZones(): void {
  answers.clear();
}
