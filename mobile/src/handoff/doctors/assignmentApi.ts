// The demo doctor list and the patient's choice of doctor (docs/server-api.md SD-4, SD-5). Strict parsers: anything unexpected
// makes the whole answer unusable, and nothing is then reported as sent. "Sent" never means a doctor has seen it.
import { CareError, careError } from '../../care/careError';
import { parseSendResult, type CaseSendResult } from '../../care/caseSendApi';
import { hasForbiddenField, isObj, onlyKeys, str } from '../../care/strict';
import type { ApiClient } from '../../storage/apiClient';
import type { DemoDoctor } from '../contract';

function invalid(): never { throw new CareError('The server answer was not in the expected form, so it is not used.', 'shape'); }

/** `GET /doctors`. Every entry must be a clearly marked demo doctor with a one-letter name; one bad entry refuses the whole list. */
export function parseDoctors(v: unknown): DemoDoctor[] {
  if (!isObj(v) || !onlyKeys(v, ['doctors']) || !Array.isArray(v.doctors)) invalid();
  const seen = new Set<string>();
  return v.doctors.map((d) => {
    if (!isObj(d) || hasForbiddenField(d) || !onlyKeys(d, ['id', 'letter', 'demo', 'available'])) invalid();
    if (!str(d.id) || !d.id || seen.has(d.id) || !str(d.letter) || !/^[A-Z]$/.test(d.letter) || d.demo !== true || typeof d.available !== 'boolean') invalid();
    seen.add(d.id);
    return { id: d.id, letter: d.letter, demo: true as const, available: d.available };
  });
}

export interface AssignmentResult extends CaseSendResult { choice: 'doctor' | 'any'; doctorId: string | null }

/** `POST /intakes/{id}/assignment`: the SD-3 send reply plus the choice. */
export function parseAssignmentResult(v: unknown, intakeId: string, doctorId: string | null): AssignmentResult {
  if (!isObj(v) || !('choice' in v) || !('doctorId' in v)) invalid();
  const { choice, doctorId: gotId, ...send } = v;
  const result = parseSendResult(send, intakeId);
  if (choice !== (doctorId === null ? 'any' : 'doctor')) invalid();
  // "any": the patient is never told which account took it, so the server keeps it null
  if (doctorId === null ? gotId !== null : gotId !== doctorId) invalid();
  return { ...result, choice: choice as 'doctor' | 'any', doctorId: gotId as string | null };
}

const path = (intakeId: string) => `/intakes/${encodeURIComponent(intakeId)}/assignment`;

export async function listDoctors(api: ApiClient): Promise<DemoDoctor[]> {
  try { return parseDoctors(await api.call('GET', '/doctors')); } catch (e) { throw careError(e); }
}

export async function assignDoctor(api: ApiClient, intakeId: string, doctorId: string | null): Promise<AssignmentResult> {
  try { return parseAssignmentResult(await api.call('POST', path(intakeId), { doctorId }), intakeId, doctorId); } catch (e) { throw careError(e); }
}
