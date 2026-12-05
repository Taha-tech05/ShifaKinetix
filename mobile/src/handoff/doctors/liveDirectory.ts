// The doctor list while the patient is signed in: the server's demo doctor list (SD-5) and its assignment route (SD-4), which also
// sends the assessment (SD-3). 'acknowledged' only when the server says it has the case for that choice.
import { openAssessmentId } from '../../care/phoneAssessment';
import { recordServerGate } from '../../server/serverStop';
import type { ApiClient } from '../../storage/apiClient';
import type { DoctorDirectory } from '../contract';
import { assignDoctor, listDoctors } from './assignmentApi';

/** `onlyOpen`: refuse to send when another assessment is open on the phone, so an older one is never reported as these answers. */
export function liveDoctorDirectory(api: ApiClient, onlyOpen = true): DoctorDirectory {
  return {
    list: () => listDoctors(api),
    assign: async (intakeId, doctorId) => {
      const open = onlyOpen ? await openAssessmentId() : null;
      if (open && open !== intakeId) return { status: 'not_sent' };
      const result = await assignDoctor(api, intakeId, doctorId);
      // only a red flag is recorded (complete: false): sending can never clear or soften a stop
      recordServerGate(intakeId, result.gate, false);
      return { status: result.state === 'sent' || result.state === 'replied' ? 'acknowledged' : result.state === 'escalated' ? 'escalated' : 'not_sent' };
    },
  };
}
