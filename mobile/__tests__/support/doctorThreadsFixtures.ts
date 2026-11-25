export const SOAP = {
  label: 'draft, awaiting clinician review',
  subjective: { patientWords: ['I have chest pain'], note: 'The patient own words, newest last.' },
  objective: ['Tapped region: Not recorded'],
  assessment: { gateVerdict: 'RED_FLAG', level: 'EMERGENCY', firedRules: [{ ruleId: 'E_chest', reason: 'x' }], note: 'No ranking or differential.' },
  plan: ['Doctor to read the full thread.'],
  generatedBy: 'code',
};
export const draft = (version: number, over: Record<string, unknown> = {}) => ({
  id: version, version, author: version === 1 ? 'ai' : 'doc', status: version === 1 ? 'draft' : 'edited', soap: SOAP,
  replyText: `Reply v${version}`, at: '2026-11-01T10:00:00Z', ...over,
});
export const summary = (n: number, status = 'escalated') => ({
  intakeId: `intake-${n}`, patientId: `p-${n}`, patientName: n === 2 ? null : `Name ${n}`, status, escalatedAt: status === 'escalated' ? '2026-11-01T10:00:00Z' : null, messageCount: n + 1,
});
export const detail = (over: Record<string, unknown> = {}, latest = 2) => ({
  thread: { intakeId: 'intake-1', patientId: 'p-1', patientName: 'Ana', status: 'escalated', escalatedAt: '2026-11-01T10:00:00Z',
    escalation: { verdict: 'RED_FLAG', level: 'EMERGENCY', firedRules: ['E_chest', 'M_breathing'], trigger: { messageId: 5, detected: [] } }, createdAt: '2026-11-01T09:00:00Z' },
  messages: [
    { id: 3, role: 'patient', kind: 'message', text: 'I have chest pain', meta: {}, at: 't1' },
    { id: 4, role: 'assistant', kind: 'message', text: 'Do you have chest pressure now?', meta: { gate: 'CLARIFY' }, at: 't2' },
  ],
  latestDraft: draft(latest), draftHistory: [draft(1), ...(latest > 1 ? [draft(latest)] : [])], ...over,
});
