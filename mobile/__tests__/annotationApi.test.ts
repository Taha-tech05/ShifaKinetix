// The 3D annotation on a doctor's reply, API side (Taha's decision, 2026-12-05): request bodies, error words, and message parsing.
import { parseChatPage } from '../src/care/chatApi';
import { followUpSent, replyProblem, replySent } from '../src/doctor/sentApi';
import { parseDetail, threadsApi } from '../src/doctor/threadsApi';
import type { Annotation } from '../src/chat/annotation';
import { en } from '../src/i18n/en';
import { AWAITING_NATIVE_REVIEW } from '../src/i18n/nativeReview';
import { roman } from '../src/i18n/roman';
import { ur } from '../src/i18n/ur';
import { ApiError } from '../src/storage/apiClient';
import type { ApiClient } from '../src/storage/apiClient';
import { CHAT_PAGE_DOCTOR } from './fixtures/careExamples';
import { detail } from './support/doctorThreadsFixtures';

const STATE = { intakeId: 'case 1', state: 'replied', sentAt: '2026-12-05T10:00:00Z', repliedAt: '2026-12-05T10:05:00Z' };
const PINS: Annotation = { pins: [
  { kind: 'structure', id: 'Deltoid_L', tag: 'muscle' },
  { kind: 'structure', id: 'Supraspinatus (L)', tag: 'tendon' },
  { kind: 'spot', point: [0.18, 1.42, 0.02], regionId: 'shoulder_left', tag: 'joint' },
], layer: 'muscle' };
const FEMUR: Annotation = { pins: [{ kind: 'structure', id: 'Femur', tag: 'bone' }], layer: 'bone' };

function fakeApi() {
  const call = jest.fn(async () => STATE);
  return { api: { call } as unknown as ApiClient, call };
}

describe('replySent and followUpSent', () => {
  test('the first reply sends annotation only when given', async () => {
    const { api, call } = fakeApi();
    expect(await replySent(api, 'case 1', 'Please rest it.')).toEqual(STATE);
    expect(call).toHaveBeenLastCalledWith('POST', '/doctor/sent/case%201/reply', { replyText: 'Please rest it.' });
    await replySent(api, 'case 1', 'These muscles.', PINS);
    expect(call).toHaveBeenLastCalledWith('POST', '/doctor/sent/case%201/reply', { replyText: 'These muscles.', annotation: PINS });
  });

  test('a follow-up sends lastSeenMessageId, and annotation only when given', async () => {
    const { api, call } = fakeApi();
    await followUpSent(api, 'case 1', 'One more thing.', 7);
    expect(call).toHaveBeenLastCalledWith('POST', '/doctor/sent/case%201/followups', { replyText: 'One more thing.', lastSeenMessageId: 7 });
    await followUpSent(api, 'case 1', 'Here.', 7, FEMUR);
    expect(call).toHaveBeenLastCalledWith('POST', '/doctor/sent/case%201/followups',
      { replyText: 'Here.', lastSeenMessageId: 7, annotation: FEMUR });
  });

  test('the annotation is sent as a copy with exactly its keys, pins included', async () => {
    const { api, call } = fakeApi();
    const extra = { ...PINS, colour: 'red', pins: PINS.pins.map((p) => ({ ...p, colour: 'red' })) } as unknown as Annotation;
    await replySent(api, 'case 1', 'x', extra);
    const body = (call.mock.calls[0] as unknown[])[2] as { annotation: object };
    expect(body.annotation).toEqual(PINS);
    expect(body.annotation).not.toBe(extra);
  });

  test('a malformed server answer is rejected', async () => {
    const call = jest.fn(async () => ({ ...STATE, intakeId: 'other' }));
    await expect(followUpSent({ call } as unknown as ApiClient, 'case 1', 'x', 1)).rejects.toThrow();
  });
});

describe('threadsApi.approve', () => {
  test('sends the annotation only when given, as a clean copy', async () => {
    const draft = { id: 1, version: 3, author: 'doctor-1', status: 'approved', replyText: 'x', at: 'a',
      soap: { label: 'l', objective: [], assessment: {}, plan: [] } };
    const call = jest.fn(async () => ({ draft, threadStatus: 'doctor_replied' }));
    const api = { call } as unknown as ApiClient;
    await threadsApi.approve(api, 'i 1', 2);
    expect(call).toHaveBeenLastCalledWith('POST', '/doctor/threads/i%201/approve', { version: 2 });
    await threadsApi.approve(api, 'i 1', 2, PINS);
    expect(call).toHaveBeenLastCalledWith('POST', '/doctor/threads/i%201/approve', { version: 2, annotation: PINS });
  });
});

describe('replyProblem', () => {
  test('ANNOTATION_MALFORMED and STALE_THREAD have their own words in every language', () => {
    expect(replyProblem(new ApiError('x', 422, 'ANNOTATION_MALFORMED'))).toBe('uxAnnotateApi.malformed');
    expect(replyProblem(new ApiError('x', 409, 'STALE_THREAD'))).toBe('uxAnnotateApi.stale');
    expect(replyProblem(new ApiError('x', 422, 'REPLY_BLOCKED'))).toBe('sentCases.blocked');
    for (const k of ['malformed', 'stale'] as const) {
      expect(en.uxAnnotateApi[k].length).toBeGreaterThan(0);
      expect(ur.uxAnnotateApi[k]).not.toBe(en.uxAnnotateApi[k]);
      expect(roman.uxAnnotateApi[k]).not.toBe(en.uxAnnotateApi[k]);
      expect(AWAITING_NATIVE_REVIEW).toContain(`uxAnnotateApi.${k}`);
    }
  });
});

describe('message parsing keeps meta.annotation', () => {
  const withDoctorMeta = (meta: object) => ({
    ...CHAT_PAGE_DOCTOR, messages: CHAT_PAGE_DOCTOR.messages.map((m) => (m.role === 'doctor' ? { ...m, meta } : m)),
  });

  test('patient chat page: a doctor message carries its annotation; others are null', () => {
    const page = parseChatPage(withDoctorMeta({ sentCase: true, annotation: PINS }));
    expect(page.messages.map((m) => m.annotation)).toEqual([null, null, PINS]);
    expect(page.messages[2].meta.annotation).toEqual(PINS);
  });

  test('patient chat page: a malformed or missing annotation is null and the page still shows', () => {
    expect(parseChatPage(withDoctorMeta({ annotation: { pins: [], layer: 'muscle' } })).messages[2].annotation).toBeNull();
    expect(parseChatPage(withDoctorMeta({ annotation: { ...PINS, layer: 'skin' } })).messages[2].annotation).toBeNull();
    expect(parseChatPage(CHAT_PAGE_DOCTOR).messages[2].annotation).toBeNull();
  });

  test('an annotation on a non-doctor message is ignored', () => {
    const page = parseChatPage({ ...CHAT_PAGE_DOCTOR,
      messages: CHAT_PAGE_DOCTOR.messages.map((m) => (m.role === 'assistant' ? { ...m, meta: { annotation: PINS } } : m)) });
    expect(page.messages[1].annotation).toBeNull();
  });

  test('doctor thread detail: the same', () => {
    const base = detail();
    const parsed = parseDetail({ ...base, messages: [
      { id: 1, role: 'patient', kind: 'message', text: 'hi', at: 'a', meta: { annotation: PINS } },
      { id: 2, role: 'doctor', kind: 'reply', text: 'These.', at: 'b', meta: { annotation: PINS } },
      { id: 3, role: 'doctor', kind: 'reply', text: 'Plain.', at: 'c', meta: {} },
      { id: 4, role: 'doctor', kind: 'reply', text: 'No meta.', at: 'd' },
    ] });
    expect(parsed.messages.map((m) => m.annotation)).toEqual([null, PINS, null, null]);
  });
});
