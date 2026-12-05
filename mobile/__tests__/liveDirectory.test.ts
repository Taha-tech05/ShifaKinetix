// The doctor list and the choice go through the server's SD-5 list and SD-4 assignment route. "Sent" only on the server's word,
// never "seen"; a red flag is never sent. Fictional data only.
import { parseAssignmentResult, parseDoctors } from '../src/handoff/doctors/assignmentApi';
import { liveDoctorDirectory } from '../src/handoff/doctors/liveDirectory';
import { clearServerStops, useServerStops } from '../src/server/serverStop';
import { ApiClient } from '../src/storage/apiClient';
import { json } from './fixtures/careExamples';

const mockOpen = jest.fn(async (): Promise<string | null> => 'i1');
jest.mock('../src/care/phoneAssessment', () => ({ openAssessmentId: () => mockOpen() }));

let calls: { url: string; body: unknown }[];
let reply: () => Response;
const api = new ApiClient('https://demo.example', 'tok',
  (async (url: string, init?: RequestInit) => {
    calls.push({ url: url.replace('https://demo.example', ''), body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return reply();
  }) as unknown as typeof fetch, false, 200);
const body = (state: string, doctorId: string | null = null, verdict = 'SAFE', level: string | null = 'ROUTINE') =>
  ({ intakeId: 'i1', state, sentAt: null, repliedAt: null, gate: { verdict, level }, message: null, choice: doctorId ? 'doctor' : 'any', doctorId });

beforeEach(() => { calls = []; clearServerStops(); mockOpen.mockResolvedValue('i1'); reply = () => json(body('sent')); });

test('any available doctor is sent through the assignment route with doctorId null', async () => {
  await expect(liveDoctorDirectory(api).assign('i1', null)).resolves.toEqual({ status: 'acknowledged' });
  expect(calls).toEqual([{ url: '/intakes/i1/assignment', body: { doctorId: null } }]);
});

test('a named demo doctor is sent with its id, and acknowledged only on the server\'s word', async () => {
  reply = () => json(body('sent', 'doc-a'));
  await expect(liveDoctorDirectory(api).assign('i1', 'doc-a')).resolves.toEqual({ status: 'acknowledged' });
  expect(calls).toEqual([{ url: '/intakes/i1/assignment', body: { doctorId: 'doc-a' } }]);
});

test('a reply naming another doctor, or naming one for "any", is refused whole', async () => {
  reply = () => json(body('sent', 'doc-b'));
  await expect(liveDoctorDirectory(api).assign('i1', 'doc-a')).rejects.toThrow();
  reply = () => json({ ...body('sent'), doctorId: 'doc-b' });
  await expect(liveDoctorDirectory(api).assign('i1', null)).rejects.toThrow();
});

test('a red flag is not "sent": it is reported as escalated, and the stop is recorded', async () => {
  reply = () => json(body('escalated', null, 'RED_FLAG', 'URGENT'));
  await expect(liveDoctorDirectory(api).assign('i1', null)).resolves.toEqual({ status: 'escalated' });
  expect(useServerStops.getState().stops.i1).toBeDefined();
});

test('another assessment open on the phone: nothing is sent, unless the caller named this one', async () => {
  mockOpen.mockResolvedValue('newer');
  await expect(liveDoctorDirectory(api).assign('i1', null)).resolves.toEqual({ status: 'not_sent' });
  expect(calls).toEqual([]);
  await expect(liveDoctorDirectory(api, false).assign('i1', null)).resolves.toEqual({ status: 'acknowledged' });
});

test('a server refusal (unavailable doctor, already assigned, unfinished) is thrown, so the list says not sent', async () => {
  for (const code of ['DOCTOR_UNAVAILABLE', 'ALREADY_ASSIGNED', 'NOT_FINISHED']) {
    reply = () => json({ detail: { code } }, 409);
    await expect(liveDoctorDirectory(api).assign('i1', null)).rejects.toThrow();
  }
  reply = () => json({ detail: 'x' }, 500);
  await expect(liveDoctorDirectory(api).assign('i1', null)).rejects.toThrow();
});

test('the list comes from GET /doctors and keeps the availability flag', async () => {
  reply = () => json({ doctors: [{ id: 'doc-a', letter: 'A', demo: true, available: true }, { id: 'doc-b', letter: 'B', demo: true, available: false }] });
  await expect(liveDoctorDirectory(api).list()).resolves.toEqual([
    { id: 'doc-a', letter: 'A', demo: true, available: true }, { id: 'doc-b', letter: 'B', demo: true, available: false }]);
  expect(calls.map((c) => c.url)).toEqual(['/doctors']);
});

describe('parseDoctors refuses the whole list on anything unexpected', () => {
  const ok = { id: 'doc-a', letter: 'A', demo: true, available: true };
  test.each([
    ['an unmarked entry', { ...ok, demo: false }],
    ['a free-text name', { ...ok, name: 'Dr Real Person' }],
    ['a missing availability flag', { id: 'doc-a', letter: 'A', demo: true }],
    ['a non-boolean availability', { ...ok, available: 'yes' }],
    ['a long letter', { ...ok, letter: 'Dr A' }],
    ['a score', { ...ok, score: 3 }],
  ])('%s', (_name, entry) => { expect(() => parseDoctors({ doctors: [entry] })).toThrow(); });
  test('a repeated id', () => { expect(() => parseDoctors({ doctors: [ok, ok] })).toThrow(); });
  test('an empty list is a list', () => { expect(parseDoctors({ doctors: [] })).toEqual([]); });
});

test('parseAssignmentResult needs the choice to match what was asked', () => {
  expect(() => parseAssignmentResult({ ...body('sent'), choice: 'doctor' }, 'i1', null)).toThrow();
  expect(parseAssignmentResult(body('sent', 'doc-a'), 'i1', 'doc-a').choice).toBe('doctor');
});
