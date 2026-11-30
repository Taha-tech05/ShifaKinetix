// Sending a finished assessment to a doctor. The server has no route for this yet (docs/pending.md SD-3), so the phone talks to an
// adapter with this shape. A real adapter replaces the fixture in adapter.ts and nothing else changes.

/** 'acknowledged' ONLY when the server has confirmed it has the case. Anything else is 'not_sent'. */
export type SendResult = { status: 'acknowledged' } | { status: 'not_sent' };

export interface HandoffAdapter {
  sendAssessment(intakeId: string): Promise<SendResult>;
}
