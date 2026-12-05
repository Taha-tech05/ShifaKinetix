// Choosing a doctor and sending the assessment. The server has no directory, assignment or access check yet (docs/pending.md SD-3
// to SD-5; request: docs/review/trace-and-description-change-request.md section 5), so the phone talks to an adapter with this
// shape. A real adapter replaces the fixture in doctors/adapter.ts and nothing else changes.
//
// There is no matching of a doctor to the patient's condition or symptoms (future scope): the list takes no input about the
// patient, and the screen shows it in the order given.

/** 'acknowledged' ONLY when the server has confirmed it has the case for that choice. Anything else is 'not_sent'. */
/** 'escalated': the case has a danger sign, so the server already shows it to the doctors; the choice was recorded. Never "sent". */
export type SendResult = { status: 'acknowledged' } | { status: 'escalated' } | { status: 'not_sent' };

/** Only clearly fake demo doctors may be listed. `letter` makes the name ("Demo Doctor A"): there is no free-text name. */
/** `available`: a demo setting (SD-5). It does NOT mean the doctor is online or will reply. Missing (the fixture) means available. */
export interface DemoDoctor { id: string; letter: string; demo: true; available?: boolean }

export interface DoctorDirectory {
  list(): Promise<DemoDoctor[]>;
  /** `doctorId` null means any available doctor. */
  assign(intakeId: string, doctorId: string | null): Promise<SendResult>;
}
