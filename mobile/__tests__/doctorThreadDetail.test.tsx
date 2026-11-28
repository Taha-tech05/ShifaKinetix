import * as expoRouter from 'expo-router';
import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import DoctorThreadRoute from '../src/app/doctor/threads/[id]';
import { useServer } from '../src/server/connection';
import { ApiClient } from '../src/storage/apiClient';
import { detail, draft } from './support/doctorThreadsFixtures';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });

let request: jest.SpyInstance;
let tree: ReturnType<typeof create>;
const text = () => JSON.stringify(tree.toJSON());
const calls = () => request.mock.calls.filter((c) => !String(c[0]).endsWith('/auth/me')).map((c) => ({ url: String(c[0]), init: c[1] as RequestInit }));
function connect(role: 'patient' | 'doctor' | 'physio') {
  useServer.setState({ status: 'connected', baseUrl: 'https://demo.example', identity: { id: 'demo', role } as never,
    api: new ApiClient('https://demo.example', 'tok', fetch, false, 200), error: '' });
}
const render = async () => { await act(async () => { tree = create(<DoctorThreadRoute />); }); };
const find = (label: string): ReactTestInstance => tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const press = async (label: string) => { await act(async () => { find(label).props.onPress(); }); };
const type = async (label: string, value: string) => {
  const input = tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onChangeText === 'function')[0];
  await act(async () => { input.props.onChangeText(value); });
};
/** GET detail answers come from this queue (the last one repeats); other routes answer as given. */
function serve(details: unknown[], others: Record<string, [unknown, number?]> = {}) {
  let i = 0;
  request.mockImplementation(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    for (const [key, [body, status]] of Object.entries(others)) if (`${method} ${url}`.endsWith(key)) return json(body, status ?? 200);
    if (method === 'GET' && String(url).endsWith('/doctor/threads/intake-1')) return json(details[Math.min(i++, details.length - 1)]);
    return json({}, 404);
  });
}

beforeEach(() => {
  request = jest.spyOn(globalThis, 'fetch');
  jest.spyOn(expoRouter, 'useLocalSearchParams').mockReturnValue({ id: 'intake-1' });
});
afterEach(() => { if (tree) act(() => tree.unmount()); request.mockRestore(); jest.restoreAllMocks(); useServer.getState().disconnect(); });

describe('who sees one conversation', () => {
  test.each(['patient', 'physio'] as const)('a %s account gets nothing and no request', async (role) => {
    connect(role);
    request.mockImplementation(async () => json({ id: 'demo', role }));
    await render();
    expect(text()).toContain('Doctor access required.');
    expect(calls()).toEqual([]);
  });
  test('disconnected: nothing, no request', async () => {
    await render();
    expect(text()).toContain('Not connected to the server.');
    expect(request).not.toHaveBeenCalled();
  });
});

describe('the doctor detail', () => {
  beforeEach(() => connect('doctor'));

  test('shows history, why it escalated, the labelled draft and no differential unless the server sent one', async () => {
    serve([detail()]);
    await render();
    expect(text()).toContain('I have chest pain');
    expect(text()).toContain('Do you have chest pressure now?');
    expect(text()).toContain('RED_FLAG');
    expect(text()).toContain('E_chest, M_breathing');
    expect(text()).toContain('AI-generated, not a diagnosis');
    expect(text()).toContain('Draft, awaiting clinician review');
    expect(text()).toContain('Reply v2');
    expect(text()).not.toContain('Doctor only. Never shown to the patient.');
    expect(calls().map((c) => c.url)).toEqual(['https://demo.example/doctor/threads/intake-1']);
  });

  test('shows a differential to the doctor only when the thread response has one', async () => {
    serve([detail({ differential: [{ condition: 'Subacromial impingement', reason: 'five of five', source: 'Michener 2009' }] })]);
    await render();
    expect(text()).toContain('Doctor only. Never shown to the patient.');
    expect(text()).toContain('Subacromial impingement');
  });

  test('Generate AI draft posts and reloads the thread', async () => {
    serve([detail({}, 1), detail({}, 2)], { 'POST https://demo.example/doctor/threads/intake-1/draft': [{ draft: draft(2) }] });
    await render();
    await press('Generate AI draft');
    expect(calls().map((c) => `${c.init.method} ${c.url.replace('https://demo.example', '')}`)).toEqual([
      'GET /doctor/threads/intake-1', 'POST /doctor/threads/intake-1/draft', 'GET /doctor/threads/intake-1']);
    expect(text()).toContain('Reply v2');
  });

  test('an edit sends baseVersion (the latest) with soap and reply text, and shows filter warnings', async () => {
    serve([detail(), detail({}, 3)], { 'PUT https://demo.example/doctor/threads/intake-1/draft': [{ draft: draft(3), warnings: ['Names a drug: ibuprofen'] }] });
    await render();
    await press('Edit draft');
    await type('Reply to the patient', 'Please come today.');
    await type('Plan (one per line)', 'Call the patient\nBook a visit');
    await press('Save edit');
    const put = calls().find((c) => c.init.method === 'PUT')!;
    const body = JSON.parse(String(put.init.body));
    expect(body.baseVersion).toBe(2);
    expect(body.replyText).toBe('Please come today.');
    expect(body.soap.plan).toEqual(['Call the patient', 'Book a visit']);
    expect(text()).toContain('Wording warnings');
    expect(text()).toContain('Names a drug: ibuprofen');
  });

  test('a stale baseVersion (409) says so, keeps the edit open and overwrites nothing', async () => {
    serve([detail()], { 'PUT https://demo.example/doctor/threads/intake-1/draft': [{ detail: { code: 'STALE' } }, 409] });
    await render();
    await press('Edit draft');
    await type('Reply to the patient', 'My edit');
    await press('Save edit');
    expect(text()).toContain('Someone else changed this draft; reload');
    expect(calls().filter((c) => c.init.method === 'PUT')).toHaveLength(1);
    expect(calls().filter((c) => c.init.method === 'POST')).toHaveLength(0);
    expect(find('Reload')).toBeTruthy();
    await press('Reload');
    expect(text()).not.toContain('Someone else changed this draft');
    expect(text()).toContain('Reply v2');
  });

  test('Approve asks first, shows exactly what the patient will read, then sends that exact version', async () => {
    serve([detail(), detail({ latestDraft: draft(4, { status: 'approved' }), thread: { ...detail().thread, status: 'doctor_replied' } })],
      { 'POST https://demo.example/doctor/threads/intake-1/approve': [{ draft: draft(4, { status: 'approved' }), threadStatus: 'doctor_replied' }] });
    await render();
    await press('Approve');
    expect(calls().some((c) => c.init.method === 'POST')).toBe(false);
    expect(text()).toContain('The patient will read exactly this:');
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Reply v2')).not.toHaveLength(0);
    await press('Yes, send it');
    const post = calls().find((c) => c.init.method === 'POST')!;
    expect(post.url).toBe('https://demo.example/doctor/threads/intake-1/approve');
    expect(JSON.parse(String(post.init.body))).toEqual({ version: 2 });
    expect(text()).toContain('Approved. The patient can now read this reply.');
  });

  test('Cancel in the confirm step sends nothing', async () => {
    serve([detail()]);
    await render();
    await press('Approve');
    await press('Cancel');
    expect(calls().some((c) => c.init.method === 'POST')).toBe(false);
  });

  test('a malformed thread is not shown', async () => {
    serve([{ thread: { intakeId: 'intake-1' }, messages: 'x' }]);
    await render();
    expect(text()).toContain('not in the expected form');
    expect(text()).not.toContain('I have chest pain');
  });

  test('a 404 gives a plain message', async () => {
    request.mockResolvedValue(json({}, 404));
    await render();
    expect(text()).toContain('This conversation was not found.');
  });
});
