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

test('no saved assessment on the server: a plain note and no calls', async () => {
  const f = jest.fn();
  await mount(f, true, null);
  expect(dump()).toContain('no saved assessment');
  expect(f).not.toHaveBeenCalled();
});
