// "Any available doctor" really sends the case; a named demo doctor is never reported as sent. Fictional data only.
import { liveDoctorDirectory } from '../src/handoff/doctors/liveDirectory';
import { clearServerStops, useServerStops } from '../src/server/serverStop';
import { ApiClient } from '../src/storage/apiClient';
import { json } from './fixtures/careExamples';

const mockOpen = jest.fn(async (): Promise<string | null> => 'i1');
jest.mock('../src/care/phoneAssessment', () => ({ openAssessmentId: () => mockOpen() }));

let calls: string[];
let reply: () => Response;
const api = new ApiClient('https://demo.example', 'tok',
  (async (url: string) => { calls.push(url.replace('https://demo.example', '')); return reply(); }) as unknown as typeof fetch, false, 200);
const body = (state: string, verdict = 'SAFE', level: string | null = 'ROUTINE') =>
  ({ intakeId: 'i1', state, sentAt: null, repliedAt: null, gate: { verdict, level }, message: null });

beforeEach(() => { calls = []; clearServerStops(); mockOpen.mockResolvedValue('i1'); reply = () => json(body('sent')); });

test('any available doctor sends, and only the answer of the server makes it acknowledged', async () => {
  await expect(liveDoctorDirectory(api).assign('i1', null)).resolves.toEqual({ status: 'acknowledged' });
  expect(calls).toEqual(['/intakes/i1/send']);
});

test('a named demo doctor sends nothing and is not reported as sent', async () => {
  await expect(liveDoctorDirectory(api).assign('i1', 'demo-a')).resolves.toEqual({ status: 'not_sent' });
  expect(calls).toEqual([]);
});

test('a red flag is not "sent" and the stop is recorded', async () => {
  reply = () => json(body('escalated', 'RED_FLAG', 'URGENT'));
  await expect(liveDoctorDirectory(api).assign('i1', null)).resolves.toEqual({ status: 'not_sent' });
  expect(useServerStops.getState().stops.i1).toBeDefined();
});

test('another assessment open on the phone: nothing is sent, unless the caller named this one', async () => {
  mockOpen.mockResolvedValue('newer');
  await expect(liveDoctorDirectory(api).assign('i1', null)).resolves.toEqual({ status: 'not_sent' });
  expect(calls).toEqual([]);
  await expect(liveDoctorDirectory(api, false).assign('i1', null)).resolves.toEqual({ status: 'acknowledged' });
});

test('a server failure is thrown, so the list says not sent', async () => {
  reply = () => json({ detail: 'x' }, 500);
  await expect(liveDoctorDirectory(api).assign('i1', null)).rejects.toThrow();
});
