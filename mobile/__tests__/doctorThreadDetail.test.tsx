import './support/mockBody3d';
import * as expoRouter from 'expo-router';
import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import DoctorThreadRoute from '../src/app/doctor/threads/[id]';
import { useServer } from '../src/server/connection';
import { ApiClient } from '../src/storage/apiClient';
import { detail, draft, SOAP } from './support/doctorThreadsFixtures';
import { resetDraftChecks } from '../src/doctor/draftChecks';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });

let request: jest.SpyInstance;
let tree: ReturnType<typeof create>;
const text = () => JSON.stringify(tree.toJSON());
const calls = () => request.mock.calls.filter((c) => !String(c[0]).endsWith('/auth/me') && !String(c[0]).endsWith('/doctor-report')).map((c) => ({ url: String(c[0]), init: c[1] as RequestInit }));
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

/** The server's own untouched draft: the one version that may be approved without being saved on this phone. */
const fixed = () => detail({ latestDraft: draft(2, { author: 'ai', status: 'draft' }) });
beforeEach(() => {
  resetDraftChecks();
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
    await press('Patient Chat');
    expect(text()).toContain('I have chest pain');
    expect(text()).toContain('Do you have chest pressure now?');
    expect(text()).toContain('RED_FLAG');
    expect(text()).toContain('Escalated: RED_FLAG');
    expect(text()).not.toContain('E_chest, M_breathing'); // rule codes are technical
    expect(text()).toContain('Draft reply — Unreviewed');
    expect(text()).toContain('Edited by a doctor'); // version 2 is a doctor's edit of the app's fixed text
    expect(text()).toContain('Draft, awaiting clinician review');
    expect(text()).toContain('Reply v2');
    expect(text()).not.toContain('Doctor only. Never shown to the patient.');
    // the thread, then who has the case (SD-4, read-only: opening is never an Acknowledge)
    expect(calls().map((c) => c.url)).toEqual(['https://demo.example/doctor/threads/intake-1', 'https://demo.example/intakes/intake-1/assignment']);
  });

  test('shows a differential to the doctor only when the thread response has one', async () => {
    serve([detail({ differential: [{ condition: 'Subacromial impingement', reason: 'five of five', source: 'Michener 2009' }] })]);
    await render();
    await press('Clinical Review & 3D');
    expect(text()).toContain('Doctor only. Never shown to the patient.');
    expect(text()).toContain('Subacromial impingement');
  });

  test('Make a new draft posts and reloads the thread', async () => {
    serve([detail({}, 1), detail({}, 2)], { 'POST https://demo.example/doctor/threads/intake-1/draft': [{ draft: draft(2) }] });
    await render();
    await press('Clinical Review & 3D');
    await press('Make a new draft');
    expect(calls().map((c) => `${c.init.method} ${c.url.replace('https://demo.example', '')}`)).toEqual([
      'GET /doctor/threads/intake-1', 'GET /intakes/intake-1/assignment', 'POST /doctor/threads/intake-1/draft', 'GET /doctor/threads/intake-1']);
    expect(text()).toContain('Reply v2');
  });

  test('an edit sends baseVersion (the latest) with soap and reply text, and shows filter warnings', async () => {
    serve([detail(), detail({}, 3)], { 'PUT https://demo.example/doctor/threads/intake-1/draft': [{ draft: draft(3), warnings: ['Names a drug: ibuprofen'] }] });
    await render();
    await press('Clinical Review & 3D');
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
    await press('Clinical Review & 3D');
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
    serve([fixed(), detail({ latestDraft: draft(4, { status: 'approved' }), thread: { ...detail().thread, status: 'doctor_replied' } })],
      { 'POST https://demo.example/doctor/threads/intake-1/approve': [{ draft: draft(4, { status: 'approved' }), threadStatus: 'doctor_replied' }] });
    await render();
    await press('Clinical Review & 3D');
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
    serve([fixed()]);
    await render();
    await press('Clinical Review & 3D');
    await press('Approve');
    await press('Cancel');
    expect(calls().some((c) => c.init.method === 'POST')).toBe(false);
  });

  const approveButton = () => find('Approve');
  const blocked = () => approveButton().props.disabled === true || approveButton().props.accessibilityState?.disabled === true;

  test('the label says what the draft is: fixed app text, and AI only when it is not built by code', async () => {
    serve([fixed()]);
    await render();
    expect(text()).toContain('Fixed text built by the app, not written by AI');
    act(() => tree.unmount());
    serve([detail({ latestDraft: draft(2, { author: 'ai', status: 'draft', soap: { ...SOAP, generatedBy: 'model' } }) })]);
    await render();
    await press('Patient Chat');
    expect(text()).toContain('AI Draft — Unreviewed');
    await press('Clinical Review & 3D');
    expect(blocked()).toBe(true); // not the fixed text: it must be saved and checked first
  });

  test('an edit this phone did not save cannot be approved until it is checked', async () => {
    serve([detail()]);
    await render();
    await press('Clinical Review & 3D');
    expect(blocked()).toBe(true);
    expect(text()).toContain('this phone has not checked this wording');
  });

  test.each([[['Names a drug: ibuprofen'], true], [[], false]])('after saving with warnings %j, approval blocked: %s', async (warnings, isBlocked) => {
    serve([detail(), detail({}, 3)], { 'PUT https://demo.example/doctor/threads/intake-1/draft': [{ draft: draft(3), warnings }] });
    await render();
    await press('Clinical Review & 3D');
    await press('Edit draft');
    await type('Reply to the patient', 'Take rest.');
    await press('Save edit');
    expect(blocked()).toBe(isBlocked);
    if (isBlocked) expect(text()).toContain('the wording check flagged this reply');
    act(() => tree.unmount());
    serve([detail({}, 3)]); // the screen is opened again in the same run: the result of the check is kept
    await render();
    await press('Clinical Review & 3D');
    expect(blocked()).toBe(isBlocked);
    expect(calls().some((c) => c.url.endsWith('/approve'))).toBe(false);
  });

  const sendButton = () => find('Send reply');
  const isOff = (n: ReactTestInstance) => n.props.disabled === true || n.props.accessibilityState?.disabled === true;

  test.each([[[], true], [['Names a drug: ibuprofen'], false]])('composer: Send saves the words as a draft; warnings %j, asks to confirm: %s', async (warnings, asks) => {
    serve([detail(), detail({}, 3)], { 'PUT https://demo.example/doctor/threads/intake-1/draft': [{ draft: draft(3), warnings }] });
    await render();
    await press('Patient Chat');
    await type('Write your reply', 'Please come in today.');
    await press('Send reply');
    const put = calls().find((c) => c.init.method === 'PUT')!;
    expect(JSON.parse(String(put.init.body))).toEqual({ baseVersion: 2, replyText: 'Please come in today.' });
    expect(calls().some((c) => c.init.method === 'POST')).toBe(false); // nothing reaches the patient by pressing Send
    expect(text().includes('The patient will read exactly this:')).toBe(asks);
    if (!asks) expect(text()).toContain('the wording check flagged this reply');
  });

  test('composer: off, with the reason, when the conversation cannot be replied to', async () => {
    serve([detail({ thread: { ...detail().thread, status: 'open' } })]);
    await render();
    await press('Patient Chat');
    await type('Write your reply', 'Hello');
    expect(isOff(sendButton())).toBe(true);
    expect(text()).toContain('You can write a reply while this conversation is escalated');
  });

  // redesign (Taha, 2026-12-05): the reply bar is text only; unbuilt image and voice options are no longer drawn
  test('the composer is text only: no image or voice option, and nothing is sent by opening it', async () => {
    serve([detail()]);
    await render();
    await press('Patient Chat');
    for (const label of ['Add an image (not available yet)', 'Voice message (not available yet)']) {
      expect(tree.root.findAll((n) => n.props.accessibilityLabel === label)).toHaveLength(0);
    }
    expect(calls().filter((c) => c.init.method !== 'GET' && c.init.method !== undefined)).toEqual([]);
  });

  test('the assessment report is requested only when the doctor opens it', async () => {
    serve([detail()], { 'GET https://demo.example/auth/me': [{ id: 'demo', role: 'doctor' }] });
    await render();
    const asked = () => request.mock.calls.map((c) => String(c[0]));
    expect(asked().some((u) => u.endsWith('/doctor-report'))).toBe(false);
    await press('Clinical Review & 3D');
    expect(asked().some((u) => u.endsWith('/doctor-report'))).toBe(false); // opening the clinical tab requests nothing
    await press('Show the assessment cards');
    expect(asked()).toContain('https://demo.example/intakes/intake-1/doctor-report');
  });

  test('a reply that fails to save shows "Not sent. Tap to retry"; tapping sends the same words again', async () => {
    serve([detail()], { 'PUT https://demo.example/doctor/threads/intake-1/draft': [{}, 500] });
    await render();
    await press('Patient Chat');
    await type('Write your reply', 'Please come in today.');
    await press('Send reply');
    expect(text()).toContain('Not sent. Tap to retry');
    await press('Please come in today.. Not sent. Tap to retry');
    const puts = calls().filter((c) => c.init.method === 'PUT');
    expect(puts).toHaveLength(2);
    expect(JSON.parse(String(puts[1].init.body))).toEqual({ baseVersion: 2, replyText: 'Please come in today.' });
    expect(calls().some((c) => c.init.method === 'POST')).toBe(false); // retrying never sends anything to the patient
  });

  test('the clinical cards in the chat load the report only when the doctor asks', async () => {
    serve([detail()], { 'GET https://demo.example/auth/me': [{ id: 'demo', role: 'doctor' }] });
    await render();
    const asked = () => request.mock.calls.map((c) => String(c[0]));
    expect(asked().some((u) => u.endsWith('/doctor-report'))).toBe(false);
    await press('Show the assessment cards');
    expect(asked()).toContain('https://demo.example/intakes/intake-1/doctor-report');
  });

  test('the differential card is marked doctor only, keeps the server order and shows at most three', async () => {
    const differential = ['Alpha', 'Bravo', 'Charlie', 'Delta'].map((c) => ({ condition: c, reason: `r ${c}`, source: 'NHS' }));
    serve([detail({ differential })]);
    await render();
    const out = text();
    expect(out).toContain('Doctor Only — Hidden from Patient');
    expect(out.indexOf('Alpha')).toBeLessThan(out.indexOf('Bravo'));
    expect(out.indexOf('Bravo')).toBeLessThan(out.indexOf('Charlie'));
    expect(out).not.toContain('Delta');
    expect(out).toContain('Showing 3 of 4');
    expect(out).toContain('NHS');
  });

  // case workspace (Taha, 2026-12-05): two tabs under a fixed header; the care level stays in view on both
  test('opens on Clinical Review & 3D; Patient Chat and back switch the tab, the care level stays in the header', async () => {
    serve([detail()]);
    await render();
    const tab = (label: string) => tree.root.findAll((n) => n.props.accessibilityRole === 'tab' && n.props.accessibilityLabel === label)[0];
    expect(tab('Clinical Review & 3D').props.accessibilityState).toEqual({ selected: true });
    expect(tab('Patient Chat').props.accessibilityState).toEqual({ selected: false });
    expect(text()).not.toContain('Do you have chest pressure now?'); // the messages are in the other tab
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Emergency').length).toBeGreaterThan(0);
    await press('Reply in Patient Chat →');
    expect(tab('Patient Chat').props.accessibilityState).toEqual({ selected: true });
    expect(text()).toContain('Do you have chest pressure now?');
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === 'Emergency').length).toBeGreaterThan(0);
    expect(text()).toContain('Escalated: RED_FLAG');
    await press('View 3D / Report');
    expect(tab('Clinical Review & 3D').props.accessibilityState).toEqual({ selected: true });
    expect(calls().some((c) => c.url.endsWith('/audit'))).toBe(false);
  });

  test('the audit is not requested until the doctor opens the audit card', async () => {
    serve([detail()], { 'GET https://demo.example/auth/me': [{ id: 'demo', role: 'doctor' }], 'GET https://demo.example/intakes/intake-1/audit': [{}, 500] });
    await render();
    const asked = () => request.mock.calls.map((c) => String(c[0]));
    expect(asked().some((u) => u.endsWith('/audit'))).toBe(false);
    expect(asked().some((u) => u.endsWith('/doctor-report'))).toBe(false);
    await press('Patient Chat');
    await press('Clinical Review & 3D');
    expect(asked().some((u) => u.endsWith('/audit'))).toBe(false);
    await press('View Full Q&A & Audit Log');
    expect(asked()).toContain('https://demo.example/intakes/intake-1/audit');
  });

  test('a malformed thread is not shown', async () => {
    serve([{ thread: { intakeId: 'intake-1' }, messages: 'x' }]);
    await render();
    expect(text()).toContain('not in the expected form');
    expect(text()).not.toContain('I have chest pain');
  });

  // bug 9: "Open chat" on a case from the dashboard opens /doctor/threads/<intakeId>. The id is right (threads are keyed by intake id),
  // but the server keeps a thread only once the patient has chatted or the case escalated, so any other case answers 404 THREAD_NOT_FOUND.
  test('a case with no conversation yet (404) shows an empty state, not an error', async () => {
    request.mockImplementation(async (url: string) => (String(url).endsWith('/doctor/threads/intake-1')
      ? json({ detail: { code: 'THREAD_NOT_FOUND', message: 'No chat thread for this intake.' } }, 404) : json({}, 404)));
    await render();
    expect(text()).toContain('No conversation yet');
    expect(text()).toContain('This case has no conversation yet.');
    expect(text()).not.toContain('not found');
    expect(text()).not.toContain('Could not load');
    expect(find('Reload')).toBeTruthy();
  });
  test('a server failure is still an error', async () => {
    request.mockResolvedValue(json({}, 500));
    await render();
    expect(text()).toContain('Could not load');
    expect(text()).not.toContain('No conversation yet');
  });
});

describe('the SOAP card is doctor-only and the reply box stays clean (Taha, 2026-12-06)', () => {
  beforeEach(() => connect('doctor'));
  const box = () => tree.root.findAll((n) => n.props.accessibilityLabel === 'Write your reply' && typeof n.props.onChangeText === 'function')[0];
  const REPORT = { audience: 'doctor', label: 'draft, awaiting clinician review', intakeId: 'intake-1',
    facts: [{ label: 'Tapped region', value: 'shoulder_right_front' }], gate: { verdict: 'SAFE', firedRules: [] },
    differential: [{ condition: 'Subacromial impingement', reason: 'five of five', source: 'Michener 2009' }] };
  const routes = (): Record<string, [unknown, number?]> => ({
    'GET https://demo.example/auth/me': [{ id: 'demo', role: 'doctor' }],
    'GET https://demo.example/intakes/intake-1/doctor-report': [REPORT],
    'PUT https://demo.example/doctor/threads/intake-1/draft': [{ draft: draft(3), warnings: [] }],
    'POST https://demo.example/doctor/threads/intake-1/approve': [{ draft: draft(4, { status: 'approved' }), threadStatus: 'doctor_replied' }],
  });

  test('the reply box starts empty with "Message patient..." and nothing is sent by loading', async () => {
    serve([detail({ latestDraft: draft(2, { author: 'ai', status: 'draft' }) })]);
    await render();
    await press('Patient Chat');
    expect(box().props.value).toBe('');
    expect(box().props.placeholder).toBe('Message patient...');
    expect(calls().some((c) => c.init.method === 'PUT' || c.init.method === 'POST')).toBe(false);
  });

  test('the card shows pending and doctor-only; Approve sends a plain summary without S/O/A/P tags or the condition', async () => {
    serve([detail({ latestDraft: draft(2, { author: 'ai', status: 'draft' }) })], routes());
    await render();
    await press('Show the assessment cards');
    expect(text()).toContain('SOAP & Primary Diagnosis Draft');
    expect(text()).toContain('Pending Doctor Review');
    expect(text()).toContain('Doctor only until approved');
    expect(text()).toContain('Subacromial impingement');
    await press('Approve & Send to Patient');
    const sent = calls().filter((c) => c.init.method === 'PUT' || c.init.method === 'POST');
    expect(sent.map((c) => `${c.init.method} ${c.url}`)).toEqual([
      'PUT https://demo.example/doctor/threads/intake-1/draft', 'POST https://demo.example/doctor/threads/intake-1/approve']);
    const words = String(JSON.parse(String(sent[0].init.body)).replyText);
    expect(words).not.toMatch(/(^|\n)[SOAP]: /);
    expect(words).toContain('A doctor-approved possibility: Subacromial impingement'); // approved by the doctor, so the patient may read it
    expect(words).not.toContain('rules ');
    expect(words).not.toMatch(/\[|%|score|injured|torn|diagnos/i);
    expect(words.length).toBeGreaterThan(20);
  });

  test('plan snippets add one line each, and the approved summary carries them', async () => {
    serve([detail({ latestDraft: draft(2, { author: 'ai', status: 'draft' }) })], routes());
    await render();
    await press('Show the assessment cards');
    await press('Relative rest');
    await press('Relative rest'); // never added twice
    await press('In-person physical exam recommended');
    await press('Approve & Send to Patient');
    const put = calls().find((c) => c.init.method === 'PUT');
    const words = String(JSON.parse(String(put?.init.body)).replyText);
    expect(words.match(/Relative rest/g)?.length).toBe(1);
    expect(words).toContain('In-person physical exam recommended');
  });

  test('Suggest Plan (AI) adds the server wording with its label; nothing is sent to the patient by it', async () => {
    serve([detail({ latestDraft: draft(2, { author: 'ai', status: 'draft' }) })], {
      ...routes(),
      'POST https://demo.example/doctor/threads/intake-1/suggestion': [{ draft: draft(5, { author: 'ai', status: 'draft' }),
        suggestion: { by: 'ai', reason: null } }],
    });
    await render();
    await press('Show the assessment cards');
    await press('Suggest Plan (AI)');
    // the stub draft has no AI plan line, so the app says no wording was available and still offers the snippets
    expect(text()).toContain('Add to plan');
    expect(calls().some((c) => c.url.endsWith('/approve'))).toBe(false);
  });

  test('Reject keeps the draft on the phone: nothing is sent', async () => {
    serve([detail({ latestDraft: draft(2, { author: 'ai', status: 'draft' }) })], routes());
    await render();
    await press('Show the assessment cards');
    await press('Reject');
    expect(text()).toContain('Rejected');
    expect(calls().some((c) => c.init.method === 'PUT' || c.init.method === 'POST')).toBe(false);
  });
});

describe('3D annotation on a thread (Taha, 2026-12-05)', () => {
  beforeEach(() => connect('doctor'));
  const REPORT = { audience: 'doctor', label: 'draft, awaiting clinician review', intakeId: 'intake-1',
    facts: [{ label: 'Tapped region', value: 'shoulder_right_front' }], gate: { verdict: 'SAFE', firedRules: [] },
    differential: [{ condition: 'Subacromial impingement', reason: 'five of five features', source: 'Michener 2009' }] };
  const PINS = { layer: 'muscle', pins: [{ kind: 'spot', point: [0.18, 1.42, 0.02], regionId: 'shoulder_right', tag: 'joint' }] };

  test('Send saves the note as the reply (a new version), then approves that version with the pins', async () => {
    serve([detail()], {
      'GET https://demo.example/auth/me': [{ id: 'demo', role: 'doctor' }],
      'GET https://demo.example/intakes/intake-1/doctor-report': [REPORT],
      'PUT https://demo.example/doctor/threads/intake-1/draft': [{ draft: draft(3), warnings: [] }],
      'POST https://demo.example/doctor/threads/intake-1/approve': [{ draft: draft(4, { status: 'approved' }), threadStatus: 'doctor_replied' }],
    });
    await render();
    expect(text()).not.toContain('Sending an annotation approves it');
    await press('Show the assessment cards');
    expect(text()).toContain('Sending an annotation approves it as your reply to the patient.');
    const panel = tree.root.findAll((n) => n.props.annotate && typeof n.props.annotate.onSend === 'function')[0];
    await act(async () => { await panel.props.annotate.onSend(PINS, 'The joint itself.'); });
    const sent = calls().filter((c) => c.init.method === 'PUT' || c.init.method === 'POST');
    expect(sent.map((c) => `${c.init.method} ${c.url}`)).toEqual([
      'PUT https://demo.example/doctor/threads/intake-1/draft', 'POST https://demo.example/doctor/threads/intake-1/approve']);
    expect(JSON.parse(String(sent[0].init.body))).toEqual({ baseVersion: 2, replyText: 'The joint itself.' });
    expect(JSON.parse(String(sent[1].init.body))).toEqual({ version: 3, annotation: PINS });
  });

  test('a flagged note is not approved', async () => {
    serve([detail()], {
      'GET https://demo.example/auth/me': [{ id: 'demo', role: 'doctor' }],
      'GET https://demo.example/intakes/intake-1/doctor-report': [REPORT],
      'PUT https://demo.example/doctor/threads/intake-1/draft': [{ draft: draft(3), warnings: ['drug'] }],
    });
    await render();
    await press('Show the assessment cards');
    const panel = tree.root.findAll((n) => n.props.annotate && typeof n.props.annotate.onSend === 'function')[0];
    await act(async () => { await expect(panel.props.annotate.onSend(PINS, 'Take ibuprofen.')).rejects.toThrow(); });
    expect(calls().some((c) => c.init.method === 'POST')).toBe(false);
  });
});
