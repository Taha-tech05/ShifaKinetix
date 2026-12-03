// The doctor list while the patient is signed in. "Any available doctor" really sends the case (SD-3): every doctor account can
// open it. A named demo doctor is NOT sent: the server cannot give a case to one doctor yet (SD-4). The list itself is still the
// fixture (SD-5). 'acknowledged' only when the server says it has the case.
import { sendCase } from '../../care/caseSendApi';
import { openAssessmentId } from '../../care/phoneAssessment';
import { recordServerGate } from '../../server/serverStop';
import type { ApiClient } from '../../storage/apiClient';
import type { DoctorDirectory } from '../contract';
import { doctorDirectory } from './adapter';

/** `onlyOpen`: refuse to send when another assessment is open on the phone, so an older one is never reported as these answers. */
export function liveDoctorDirectory(api: ApiClient, onlyOpen = true): DoctorDirectory {
  return {
    list: () => doctorDirectory.list(),
    assign: async (intakeId, doctorId) => {
      if (doctorId !== null) return doctorDirectory.assign(intakeId, doctorId);
      const open = onlyOpen ? await openAssessmentId() : null;
      if (open && open !== intakeId) return { status: 'not_sent' };
      const result = await sendCase(api, intakeId);
      // only a red flag is recorded (complete: false): sending can never clear or soften a stop
      recordServerGate(intakeId, result.gate, false);
      return { status: result.state === 'sent' || result.state === 'replied' ? 'acknowledged' : 'not_sent' };
    },
  };
}
