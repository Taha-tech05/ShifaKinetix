import { act, create } from 'react-test-renderer';
import { MyCareThread } from '../src/care/MyCareThread';
import { ApiClient } from '../src/storage/apiClient';
import { CHAT_PAGE, CHAT_PAGE_DOCTOR, json } from './fixtures/careExamples';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let tree: ReturnType<typeof create>;
const dump = () => JSON.stringify(tree.toJSON());
const client = (fn: jest.Mock) => new ApiClient('https://demo.example', 'tok', fn as unknown as typeof fetch, false, 200);
const urls = (f: jest.Mock) => f.mock.calls.map((c) => (c as unknown as [string])[0]);
const tick = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

const mount = async (f: jest.Mock | null, focused = true, intakeId: string | null = 'demo-chat-1') => {
  await act(async () => { tree = create(<MyCareThread api={f ? client(f) : null} intakeId={intakeId} focused={focused} pollMs={15000} />); });
  await tick(0);
};

test('disconnected: not-connected note and no calls, even after time passes', async () => {
  await mount(null);
  await tick(60000);
  expect(dump()).toContain('Not connected to the server');
});

test('shows only approved doctor replies and the patient\'s own words, never the assistant text', async () => {
  const f = jest.fn(async () => json(CHAT_PAGE_DOCTOR));
  await mount(f);
  expect(dump()).toContain('Please come to the clinic tomorrow.');
  expect(dump()).toContain('Your doctor has replied.');
  expect(dump()).not.toContain('Do you have chest pressure');
});

test('polls with since every 15 s while focused and stops on unmount', async () => {
  const f = jest.fn(async () => json(CHAT_PAGE));
  await mount(f);
  expect(urls(f)).toEqual(['https://demo.example/intakes/demo-chat-1/chat?limit=100&include=messaging']);
  await tick(15000);
  expect(urls(f)[1]).toBe('https://demo.example/intakes/demo-chat-1/chat?since=2&limit=100&include=messaging');
  await tick(15000);
  expect(f).toHaveBeenCalledTimes(3);
  await act(async () => { tree.unmount(); });
  await tick(60000);
  expect(f).toHaveBeenCalledTimes(3);
});

test('no polling while unfocused, and it stops when the screen loses focus', async () => {
  const f = jest.fn(async () => json(CHAT_PAGE));
  await mount(f, false);
  await tick(60000);
  expect(f).not.toHaveBeenCalled();
  await act(async () => { tree.update(<MyCareThread api={client(f)} intakeId="demo-chat-1" focused pollMs={15000} />); });
  await tick(0);
  expect(f).toHaveBeenCalledTimes(1);
  await act(async () => { tree.update(<MyCareThread api={client(f)} intakeId="demo-chat-1" focused={false} pollMs={15000} />); });
  await tick(60000);
  expect(f).toHaveBeenCalledTimes(1);
});

test('REGION_NOT_ENABLED: a plain note and no retry loop', async () => {
  const f = jest.fn(async () => json({ detail: { code: 'REGION_NOT_ENABLED' } }, 409));
  await mount(f);
  expect(dump()).toContain('not available for this area yet');
  await tick(60000);
  expect(f).toHaveBeenCalledTimes(1);
});

test('a page with a ranking field is rejected and not shown', async () => {
  const f = jest.fn(async () => json({ ...CHAT_PAGE_DOCTOR, differential: [] }));
  await mount(f);
  expect(dump()).not.toContain('Please come to the clinic');
  expect(dump()).toContain('not in the expected form');
});

test('the doctor conversation starts empty: the AI chat answers on the same assessment are not shown in it, the doctor\'s messages are', async () => {
  const page = { ...CHAT_PAGE, status: 'escalated', messages: [
    { id: 1, role: 'assistant', kind: 'message', text: 'Which side hurts?', meta: { gate: 'SAFE' }, at: '2026-01-01T00:00:00Z' },
    { id: 2, role: 'patient', kind: 'message', text: 'Side', meta: {}, at: '2026-01-01T00:00:01Z' },
    { id: 3, role: 'patient', kind: 'message', text: 'No', meta: { lang: 'en' }, at: '2026-01-01T00:00:02Z' },
    { id: 4, role: 'patient', kind: 'message', text: 'my words to the doctor', meta: { lang: 'en', to: 'doctor' }, at: '2026-01-01T00:00:03Z' },
    // on a thread a danger sign raised, the server keeps no `to`: the message box's own clientMessageId tells it apart
    { id: 5, role: 'patient', kind: 'message', text: 'more words to the doctor', meta: { lang: 'en', clientMessageId: 'c-1' }, at: '2026-01-01T00:00:04Z' },
    { id: 6, role: 'doctor', kind: 'reply', text: 'Please come in today.', meta: {}, at: '2026-01-01T00:00:05Z' },
  ], lastId: 6, doctorReplied: true, lastDoctorMessageId: 6, lastDoctorMessageAt: '2026-01-01T00:00:05Z' };
  const f = jest.fn(async () => json(page));
  await mount(f);
  const out = dump();
  expect(out).not.toContain('"Side"');
  expect(out).not.toContain('"No"');
  expect(out).not.toContain('Which side hurts?');
  expect(out).toContain('my words to the doctor');
  expect(out).toContain('more words to the doctor');
  expect(out).toContain('Please come in today.');
});

test('there is no "Check for replies" button: the open thread polls on its own', async () => {
  const f = jest.fn(async () => json(CHAT_PAGE));
  await mount(f);
  expect(dump()).not.toContain('Check for replies');
});

test('no saved assessment on the server: a plain note and no calls', async () => {
  const f = jest.fn();
  await mount(f, true, null);
  expect(dump()).toContain('no saved assessment');
  expect(f).not.toHaveBeenCalled();
});
