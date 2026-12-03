/** Real request and response shapes copied from docs/api-examples.md (chat, polling, escalation, write-in matcher). */
export const CHAT_REQUEST = { text: 'my shoulder hurts at night', lang: 'en' };
export const CHAT_REPLY = {
  aiLabel: 'AI-generated, not a diagnosis', threadStatus: 'open', escalated: false,
  reply: { text: 'Does the pain get worse when you lift the arm overhead?', kind: 'message' },
  gate: { verdict: 'SAFE', level: 'ROUTINE' },
  next: { action: 'ask_question', questionId: 'CHAT_SHOULDER_OVERHEAD', clarification: false,
    wording: 'Does the pain get worse when you lift the arm overhead?', type: 'yes_no', options: ['Yes', 'No'] }, detected: [],
};
export const CHAT_ESCALATED = {
  aiLabel: 'AI-generated, not a diagnosis', threadStatus: 'escalated', escalated: true,
  reply: { text: 'Please talk to a doctor about your shoulder before trying any movements.', kind: 'escalation' },
  gate: { verdict: 'RED_FLAG', level: 'EMERGENCY' },
  next: { action: 'escalate', message: 'Please talk to a doctor about your shoulder before trying any movements.' }, detected: [],
};
/** What the server sends for a later message on an escalated thread (copied from a temporary server): no next step. */
export const CHAT_NOTICE = {
  aiLabel: 'AI-generated, not a diagnosis', threadStatus: 'escalated', escalated: true,
  reply: { text: 'A doctor has been asked to look at your messages. Please wait for their reply, and seek urgent care if you feel worse.', kind: 'notice' },
  gate: { verdict: 'RED_FLAG', level: 'EMERGENCY' }, next: null, detected: [],
};
export const CHAT_PAGE = {
  intakeId: 'demo-chat-1', status: 'open',
  messages: [
    { id: 1, role: 'patient', kind: 'message', text: 'my shoulder hurts at night', meta: { lang: 'en' }, at: '2026-01-01T00:00:00Z' },
    { id: 2, role: 'assistant', kind: 'message', text: 'Does the pain get worse when you lift the arm overhead?',
      meta: { gate: 'SAFE', next: { action: 'ask_question', questionId: 'CHAT_SHOULDER_OVERHEAD', wording: 'Does the pain get worse when you lift the arm overhead?', type: 'yes_no', options: ['Yes', 'No'] } }, at: '2026-01-01T00:00:01Z' },
  ],
  lastId: 2, moreAvailable: false, doctorReplied: false, lastDoctorMessageId: null, lastDoctorMessageAt: null,
};
export const CHAT_PAGE_DOCTOR = {
  ...CHAT_PAGE, status: 'doctor_replied',
  messages: [...CHAT_PAGE.messages, { id: 3, role: 'doctor', kind: 'message', text: 'Please come to the clinic tomorrow.', meta: {}, at: '2026-01-01T00:05:00Z' }],
  lastId: 3, doctorReplied: true, lastDoctorMessageId: 3, lastDoctorMessageAt: '2026-01-01T00:05:00Z',
};
export const MATCH_REQUEST = { intake_id: 'demo-1', question_id: 'fever', text: 'no', lang: 'en' };
export const MATCH_RESPONSE = {
  match_id: 1, option_id: 'no', confidence: 0.9, needs_confirm: false, red_flag_hit: false, result: 'matched',
  escalated: false, opened_question_ids: [], message: null,
};
export const CONFIRM_RESPONSE = { status: 'confirmed', option_id: 'no', gate: { verdict: 'SAFE', level: 'ROUTINE' }, escalated: false };
export const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
