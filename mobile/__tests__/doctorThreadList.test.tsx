import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import DoctorThreadsRoute from '../src/app/doctor/(tabs)/threads';
import { useServer } from '../src/server/connection';
import { ApiClient } from '../src/storage/apiClient';
import { summary } from './support/doctorThreadsFixtures';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });

let request: jest.SpyInstance;
let tree: ReturnType<typeof create>;
const text = () => JSON.stringify(tree.toJSON());
const urls = () => request.mock.calls.map((c) => String(c[0])).filter((u) => !u.endsWith('/auth/me'));
function connect(role: 'patient' | 'doctor' | 'physio') {
  useServer.setState({ status: 'connected', baseUrl: 'https://demo.example', identity: { id: 'demo', role } as never,
    api: new ApiClient('https://demo.example', 'tok', fetch, false, 200), error: '' });
}
const render = async () => { await act(async () => { tree = create(<DoctorThreadsRoute />); }); };
const find = (label: string): ReactTestInstance => tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const press = async (label: string) => { await act(async () => { find(label).props.onPress(); }); };

beforeEach(() => { request = jest.spyOn(globalThis, 'fetch'); });
afterEach(() => { if (tree) act(() => tree.unmount()); request.mockRestore(); useServer.getState().disconnect(); });

describe('who sees the thread list', () => {
  test.each(['patient', 'physio'] as const)('a %s account gets nothing and makes no thread request', async (role) => {
    connect(role);
    request.mockImplementation(async () => json({ id: 'demo', role }));
    await render();
    expect(text()).toContain('Doctor access required.');
    expect(urls()).toEqual([]);
  });
  test('disconnected gets nothing and makes no request', async () => {
    await render();
    expect(text()).toContain('Not connected to the server.');
    expect(request).not.toHaveBeenCalled();
  });
});

describe('the doctor list', () => {
  beforeEach(() => connect('doctor'));
  test('starts on escalated, shows names, a plain id fallback, a status badge and the escalated mark', async () => {
    request.mockImplementation(async () => json({ threads: [summary(1), summary(2), summary(3, 'open')], total: 3 }));
    await render();
    expect(urls()).toEqual(['https://demo.example/doctor/threads?status=escalated&limit=20&offset=0']);
    expect(text()).toContain('Name 1');
    expect(text()).toContain('Patient p-2');
    expect(text()).toContain('Needs a doctor');
    expect(find('Name 3. Open. 4 messages')).toBeTruthy();
  });
  test('filter chips ask for that status from the start', async () => {
    request.mockImplementation(async () => json({ threads: [], total: 0 }));
    await render();
    await press('Doctor replied');
    expect(urls()[1]).toBe('https://demo.example/doctor/threads?status=doctor_replied&limit=20&offset=0');
    expect(text()).toContain('No conversations with this status.');
  });
  test('Load more asks for the next page and appends it', async () => {
    const first = Array.from({ length: 20 }, (_, i) => summary(i + 10));
    request.mockResolvedValueOnce(json({ threads: first, total: 21 })).mockResolvedValueOnce(json({ threads: [summary(99)], total: 21 }));
    await render();
    await press('Load more');
    expect(urls()[1]).toBe('https://demo.example/doctor/threads?status=escalated&limit=20&offset=20');
    expect(text()).toContain('Name 99');
    expect(text()).toContain('Name 10');
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Load more')).toHaveLength(0);
  });
  test('Refresh reloads from the first page', async () => {
    request.mockImplementation(async () => json({ threads: [summary(1)], total: 1 }));
    await render();
    await press('Refresh');
    expect(urls()).toHaveLength(2);
    expect(urls()[1]).toContain('offset=0');
  });
  test('a failed load shows a plain error and Try again works', async () => {
    request.mockResolvedValueOnce(json({}, 500)).mockResolvedValueOnce(json({ threads: [summary(1)], total: 1 }));
    await render();
    expect(text()).toContain('Could not load');
    await press('Try again');
    expect(text()).toContain('Name 1');
  });
  test('a malformed answer is not shown', async () => {
    request.mockImplementation(async () => json({ threads: [{ intakeId: 'x', status: 'open' }], total: 1 }));
    await render();
    expect(text()).toContain('not in the expected form');
  });
});
