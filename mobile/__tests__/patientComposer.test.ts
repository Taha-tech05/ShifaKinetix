import { composerDecision, newClientMessageId, nextRetryMs, RETRY_MS, shouldKeepRetrying } from '../src/care/patientComposer';
import type { ChatLang } from '../src/care/chatApi';

const base = { urgent: false, status: 'escalated' as const, level: null, region: 'shoulder', lang: 'en' as ChatLang, server: null };

test('no box on the urgent takeover screen, and none at EMERGENCY', () => {
  expect(composerDecision({ ...base, urgent: true }).show).toBe(false);
  expect(composerDecision({ ...base, level: 'EMERGENCY', status: 'doctor_replied' }).show).toBe(false);
});

test('no box outside a doctor thread', () => {
  expect(composerDecision({ ...base, status: null }).show).toBe(false);
  expect(composerDecision({ ...base, status: 'open' }).show).toBe(false);
});

test('the box shows on an escalated or answered thread', () => {
  expect(composerDecision(base)).toEqual({ show: true, offReason: null });
  expect(composerDecision({ ...base, status: 'doctor_replied' })).toEqual({ show: true, offReason: null });
});

test('on for every region that has a phrase list (all of them after T17)', () => {
  for (const region of ['shoulder', 'knee', 'ankle', 'lumbar', 'neck', 'hip', 'elbow', 'wrist', 'chest', 'abdomen', 'calf', 'forearm', 'head']) {
    expect(composerDecision({ ...base, region })).toEqual({ show: true, offReason: null });
  }
  expect(composerDecision({ ...base, region: null })).toEqual({ show: true, offReason: 'care.composerOffRegion' });
});

test('off without a phrase list for the language', () => {
  expect(composerDecision({ ...base, lang: 'fr' as ChatLang })).toEqual({ show: true, offReason: 'care.composerOffLanguage' });
});

test('off when the server says this case has no doctor thread yet', () => {
  expect(composerDecision({ ...base, server: { canSend: false, reason: 'case_not_sent' } }))
    .toEqual({ show: true, offReason: 'care.composerOffNotSent' });
  expect(composerDecision({ ...base, server: { canSend: false, reason: 'region_not_enabled' } }))
    .toEqual({ show: true, offReason: 'care.composerOffRegion' });
  expect(composerDecision({ ...base, server: { canSend: true, reason: null } })).toEqual({ show: true, offReason: null });
});

test('429 retries with backoff and then stops', () => {
  expect(RETRY_MS).toEqual([30000, 60000, 120000]);
  expect([0, 1, 2, 3].map(nextRetryMs)).toEqual([30000, 60000, 120000, 120000]);
  expect([0, 1, 2, 3].map(shouldKeepRetrying)).toEqual([true, true, true, false]);
});

test('a client message id is stable-shaped and carries no words', () => {
  const id = newClientMessageId(1700000000000, 0.123456789);
  expect(id).toMatch(/^[A-Za-z0-9_-]{1,100}$/);
  expect(id).toBe(newClientMessageId(1700000000000, 0.123456789));
  expect(id).not.toContain(' ');
});

test('a doctor reply on a still-open thread (a case sent while safe) opens the box; an urgent one still does not', () => {
  expect(composerDecision({ ...base, status: 'open', doctorReplied: true })).toEqual({ show: true, offReason: null });
  expect(composerDecision({ ...base, status: 'open', doctorReplied: true, urgent: true }).show).toBe(false);
});
