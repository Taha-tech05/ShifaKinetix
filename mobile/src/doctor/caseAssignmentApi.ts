// The doctor's side of SD-4 (docs/server-api.md): who a case is assigned to, Take (a case offered to any available doctor) and
// Acknowledge (the assigned doctor has seen a danger sign). Like the other doctor parsers, unknown keys are ignored; the known ones
// are checked and anything wrong refuses the whole answer.
import type { ApiClient } from '../storage/apiClient';

export interface DoctorAssignment {
  intakeId: string;
  choice: 'doctor' | 'any' | null;
  doctorId: string | null;
  assignedToYou: boolean;
  canTake: boolean;
  acknowledgedAt: string | null;
  canAcknowledge: boolean;
  openToAll: boolean;
}

const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const bool = (v: unknown): v is boolean => typeof v === 'boolean';

export function parseDoctorAssignment(v: unknown, intakeId: string): DoctorAssignment {
  const ok = obj(v) && v.intakeId === intakeId && (v.choice === null || v.choice === 'doctor' || v.choice === 'any')
    && (v.doctorId === null || typeof v.doctorId === 'string') && bool(v.assignedToYou) && bool(v.canTake)
    && (v.acknowledgedAt === null || typeof v.acknowledgedAt === 'string') && bool(v.canAcknowledge) && bool(v.openToAll);
  if (!ok) throw new Error('The server answer was not in the expected form, so it is not used.');
  const a = v as unknown as DoctorAssignment;
  return { intakeId, choice: a.choice, doctorId: a.doctorId, assignedToYou: a.assignedToYou, canTake: a.canTake,
    acknowledgedAt: a.acknowledgedAt, canAcknowledge: a.canAcknowledge, openToAll: a.openToAll };
}

const id = (intakeId: string) => encodeURIComponent(intakeId);

export const caseAssignmentApi = {
  get: async (api: ApiClient, intakeId: string) => parseDoctorAssignment(await api.call('GET', `/intakes/${id(intakeId)}/assignment`), intakeId),
  take: async (api: ApiClient, intakeId: string) => parseDoctorAssignment(await api.call('POST', `/doctor/cases/${id(intakeId)}/take`), intakeId),
  acknowledge: async (api: ApiClient, intakeId: string) =>
    parseDoctorAssignment(await api.call('POST', `/doctor/cases/${id(intakeId)}/acknowledge`), intakeId),
};
