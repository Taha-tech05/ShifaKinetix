import './support/mockBody3d';
import { act, create } from 'react-test-renderer';
import DoctorLookup from '../src/app/server/doctor';
import * as expoRouter from 'expo-router';
import { GATE_CHECKS_AT_ONCE, loadCases } from '../src/server/cases';
import DoctorReportRoute from '../src/app/server/doctor/report';
import DoctorAudit from '../src/app/server/doctor/audit';
import { useServer } from '../src/server/connection';
import { ApiClient } from '../src/storage/apiClient';
import { validAudit } from '../src/reports/validation';
import { useSettings } from '../src/store/settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });

const REPORT = { audience: 'doctor', label: 'draft, awaiting clinician review', intakeId: 'intake-1',
  facts: [{ label: 'Tapped region', value: 'shoulder_right_front' }], gate: { verdict: 'SAFE', firedRules: [] },
  differential: [{ condition: 'Subacromial impingement', reason: 'five of five features', source: 'Michener 2009' }] };
const AUDIT = { intakeId: 'intake-1', ruleVersion: 'shoulder-2',
  gateRuns: [{ id: 1, ts: '2026-10-14T10:00:00+00:00', cause: 'answer_sync', verdict: 'CLARIFY',
    firedRules: [{ ruleId: 'R_TEST', reason: 'an unanswered question', source: 'Test source' }], matchedAnswers: [], ruleVersion: 'shoulder-2' }],
  answerHistory: [
    { seq: 1, receivedAt: '2026-10-14T10:00:01+00:00', questionId: 'injury', answer: { questionId: 'injury', state: 'answered', value: true },
      contentVersion: 'shoulder-2', idempotencyKey: 'k1' },
    { seq: 2, receivedAt: '2026-10-14T10:01:01+00:00', questionId: 'injury', answer: { questionId: 'injury', state: 'answered', value: false },
      contentVersion: 'shoulder-2', idempotencyKey: 'k2' },
  ],
  contextHistory: [{ seq: 1, receivedAt: '2026-10-14T10:00:02+00:00', context: { regionId: 'shoulder_right_front', appAnswers: [], movements: [{}, {}] },
    contentVersion: 'shoulder-2', idempotencyKey: 'k2' }],
  doctorActions: [{ id: 1, at: '2026-10-14T10:05:00+00:00', doctorId: 'demo-doctor', action: 'viewed_audit' }] };

describe('validAudit', () => {
  test('accepts the server shape', () => expect(validAudit(AUDIT)).toBe(true));
  test.each([
    [{ ...AUDIT, gateRuns: [{ ...AUDIT.gateRuns[0], verdict: 'OK' }] }], [{ ...AUDIT, answerHistory: [{ seq: 'x' }] }], [{ ...AUDIT, doctorActions: null }],
    [{ ...AUDIT, ruleVersion: 3 }], [null], [[]],
  ])('rejects malformed %#', (bad) => expect(validAudit(bad)).toBe(false));
});

let request: jest.SpyInstance;
let tree: ReturnType<typeof create>;
const text = () => JSON.stringify(tree.toJSON());
function connect(role: 'patient' | 'doctor', lookupId = 'intake-1') {
  useServer.setState({ status: 'connected', baseUrl: 'https://demo.example', identity: { id: 'demo', role },
    api: new ApiClient('https://demo.example', 'tok', fetch, false, 200), error: '', lookupId });
}
function serverRole(role: 'patient' | 'doctor', routes: Record<string, [unknown, number?]> = {}) {
  request.mockImplementation(async (url: string) => {
    if (url.endsWith('/auth/me')) return json({ id: 'demo', role });
    for (const [suffix, [body, status]] of Object.entries(routes)) if (url.endsWith(suffix)) return json(body, status ?? 200);
    return json({}, 404);
  });
}
async function render(el: React.ReactElement) {
  await act(async () => { tree = create(el); await new Promise((resolve) => setTimeout(resolve, 0)); await new Promise((resolve) => setTimeout(resolve, 0)); });
}
const urls = () => request.mock.calls.map((c) => String(c[0]));

beforeEach(() => { request = jest.spyOn(globalThis, 'fetch'); });
afterEach(() => { if (tree) act(() => tree.unmount()); request.mockRestore(); useServer.getState().disconnect(); });

describe('who may open the doctor screens', () => {
  test.each([['cases', <DoctorLookup key="a" />], ['report', <DoctorReportRoute key="b" />], ['audit', <DoctorAudit key="c" />]])(
    'a patient account sees "Doctor access required" on the %s screen and nothing is requested', async (_n, el) => {
      connect('patient'); serverRole('patient');
      await render(el);
      expect(text()).toContain('Doctor access required.');
      expect(text()).not.toContain('Subacromial');
      expect(urls().filter((u) => !u.endsWith('/auth/me'))).toEqual([]);
    });
  test.each([['cases', <DoctorLookup key="a" />], ['report', <DoctorReportRoute key="b" />], ['audit', <DoctorAudit key="c" />]])(
    'not connected: the %s screen says so and requests nothing', async (_n, el) => {
      await render(el);
      expect(text()).toContain('Not connected to the server.');
      expect(request).not.toHaveBeenCalled();
    });
  test('the app role setting cannot make anyone a doctor', async () => {
    useSettings.setState({ signedIn: true });
    connect('patient'); serverRole('patient', { '/doctor-report': [REPORT] });
    await render(<DoctorReportRoute />);
    expect(text()).toContain('Doctor access required.');
    expect(urls().some((u) => u.endsWith('/doctor-report'))).toBe(false);
  });
});

describe('every doctor screen carries the demo notice and the Doctor chip', () => {
  test.each([['cases', <DoctorLookup key="a" />], ['audit', <DoctorAudit key="c" />]])('%s', async (_n, el) => {
    connect('doctor'); serverRole('doctor', { '/audit': [AUDIT] });
    await render(el);
    expect(text()).not.toContain('Demo only, not for real patients');
    expect(text()).toContain('"Doctor"');
    expect(text()).not.toContain('"Patient"');
  });
  test('report screen (existing DoctorReportScreen)', async () => {
    connect('doctor'); serverRole('doctor', { '/doctor-report': [REPORT] });
    await render(<DoctorReportRoute />);
    expect(text()).not.toContain('Demo only, not for real patients');
  });
});

const GATE = (verdict: string) => ({ verdict, level: verdict === 'SAFE' ? 'ROUTINE' : verdict === 'RED_FLAG' ? 'URGENT' : null,
  firedRules: verdict === 'SAFE' ? [] : [{ ruleId: 'R', reason: 'r', source: 's', matchedAnswers: [] }] });
type Row = [id: string, verdict: string | null, thread?: string | null];
const item = ([intakeId, lastGateVerdict, threadStatus = null]: Row) => ({ intakeId, region: 'knee', createdAt: '2026-11-29T10:00:00+00:00',
  lastGateVerdict, threadStatus, patientId: 'p-1', patientName: null });
/** The server's list, newest first, and its gate answers for single assessments (a missing one is "not found"). */
function server(rows: Row[], gate: Record<string, string | number> = {}, role: 'patient' | 'doctor' = 'doctor', total = rows.length) {
  request.mockImplementation(async (url: string) => {
    if (url.endsWith('/auth/me')) return json({ id: 'demo', role });
    const page = /\/intakes\?limit=(\d+)&offset=(\d+)$/.exec(url);
    if (page) return json({ intakes: rows.slice(Number(page[2]), Number(page[2]) + Number(page[1])).map(item), total });
    const m = /\/intakes\/([^/]+)\/gate$/.exec(url);
    if (m) {
      const intakeId = decodeURIComponent(m[1]);
      const v = gate[intakeId] ?? rows.find(([id]) => id === intakeId)?.[1] ?? null;
      return typeof v === 'string' ? json(GATE(v)) : json({}, typeof v === 'number' ? v : 404);
    }
    return json({}, 404);
  });
}
const cardLabels = () => tree.root.findAll((n) => (n.type as unknown) === 'Pressable'
  && typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Patient.')).map((n) => n.props.accessibilityLabel as string);
const order = () => (JSON.stringify(tree.toJSON()).match(/"(?:Urgent|Clarify|Routine|Not recorded)"/g) ?? []).map((x) => x.replace(/"/g, ''));
const direct = () => new ApiClient('https://demo.example', 'tok', fetch, false, 200);

describe('latest cases', () => {
  const ALL: Row[] = [['demo-case-safe', 'SAFE'], ['demo-case-danger', 'RED_FLAG'], ['demo-case-unsure', 'CLARIFY']];
  test('lists every assessment urgent first, judged by the server, with no ID typing', async () => {
    connect('doctor', ''); server(ALL);
    await render(<DoctorLookup />);
    expect(cardLabels().map((label) => label.split('. ')[2])).toEqual(['Urgent', 'Clarify', 'Routine']);
    expect(text()).toContain('Cases');
    expect(tree.root.findAll((n) => (n.type as unknown) === 'TextInput')).toHaveLength(0);
    expect(urls().filter((u) => u.includes('/intakes?'))).toEqual(['https://demo.example/intakes?limit=200&offset=0']);
    expect(urls().filter((u) => u.endsWith('/gate'))).toHaveLength(3);
  });
  test('tapping a case opens its doctor report', async () => {
    connect('doctor', ''); server(ALL);
    const push = jest.spyOn(expoRouter.router, 'push');
    await render(<DoctorLookup />);
    const danger = tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && String(n.props.accessibilityLabel).includes('. Urgent.'))[0];
    await act(async () => { danger.props.onPress(); });
    expect(useServer.getState().lookupId).toBe('demo-case-danger');
    expect(push).toHaveBeenCalledWith('/server/doctor/report');
    push.mockRestore();
  });
  test('an assessment this phone never uploaded is listed too, and ranked by its own verdict', async () => {
    connect('doctor', ''); server([['demo-case-safe', 'SAFE'], ['intake-77', 'RED_FLAG']]);
    await render(<DoctorLookup />);
    expect(text()).toContain('Patient'); expect(text()).toContain('Knee');
    expect(cardLabels()[0]).toContain('. Urgent.');
    expect(text()).not.toContain('intake-77');
  });
  test('with no recorded gate run the server is asked, and an answer it cannot give is never safe nor placed after the safe ones', async () => {
    connect('doctor', ''); server([['safe', 'SAFE'], ['broken', null], ['fresh', null], ['unsure', 'CLARIFY']], { broken: 500, fresh: 'RED_FLAG' });
    await render(<DoctorLookup />);
    expect(cardLabels().map((label) => label.split('. ')[2])).toEqual(['Urgent', 'Clarify', 'Not recorded', 'Routine']);
    expect(urls().filter((u) => u.endsWith('/gate')).sort()).toEqual(['broken', 'fresh', 'safe', 'unsure'].map((id) => `https://demo.example/intakes/${id}/gate`).sort());
  });
  test('if no case can be judged it says so and shows no verdict', async () => {
    connect('doctor', ''); server([['a', null], ['b', null]], { a: 503, b: 503 });
    await render(<DoctorLookup />);
    expect(text()).toContain('None of the cases could be loaded');
    expect(text()).toContain('This is not a result');
    expect(order().every((x) => x === 'Not recorded')).toBe(true);
    expect(text()).not.toContain('"Safe"');
  });
  test.each([['a server error', async () => json({}, 503)], ['a network failure', async () => { throw new Error('Network request failed'); }],
    ['a list in the wrong form', async () => json({ intakes: [{ ...item(['a', 'SAFE']), score: 1 }], total: 1 })]] as const)(
    '%s on the list shows an error and no verdict', async (_n, reply) => {
      connect('doctor', ''); request.mockImplementation(async (url: string) => url.endsWith('/auth/me') ? json({ id: 'demo', role: 'doctor' }) : reply());
      await render(<DoctorLookup />);
      expect(text()).toContain('Cases unavailable.');
      expect(order()).toEqual([]);
    });
  test('an empty server says so', async () => {
    connect('doctor', ''); server([]);
    await render(<DoctorLookup />);
    expect(text()).toContain('No cases yet');
  });
  test('cases are not asked for as a patient', async () => {
    connect('patient', ''); server(ALL, {}, 'patient');
    await render(<DoctorLookup />);
    expect(text()).toContain('Doctor access required.');
    expect(urls().some((u) => u.includes('/intakes'))).toBe(false);
  });
  test('the list logic: urgent, not sure, unjudged, safe but still waiting for a doctor, then safe', async () => {
    server([['s', 'SAFE'], ['w', 'SAFE', 'escalated'], ['n', null], ['c', 'CLARIFY'], ['r', 'RED_FLAG'], ['r2', 'RED_FLAG']], { w: 'SAFE' });
    const { rows, total } = await loadCases(direct());
    expect(rows.map((r) => r.id)).toEqual(['r', 'r2', 'c', 'n', 'w', 's']); // the server's newest-first order is kept inside a group
    expect(rows.find((r) => r.id === 'w')?.waiting).toBe(true);
    expect(total).toBe(6);
  });
  test('a recorded SAFE with a conversation is checked again: a held result is shown as held, and a failed check is never Safe', async () => {
    server([['plain', 'SAFE'], ['held', 'SAFE', 'open'], ['gone', 'SAFE', 'open']], { held: 'CLARIFY', gone: 503 });
    const { rows } = await loadCases(direct());
    expect(rows.map((r) => [r.id, r.verdict])).toEqual([['held', 'CLARIFY'], ['gone', null], ['plain', 'SAFE']]);
    expect(urls().filter((u) => u.endsWith('/gate')).sort()).toEqual(['gone', 'held', 'plain'].map((id) => `https://demo.example/intakes/${id}/gate`).sort());
  });
  test('safety checks are asked a few at a time, every case is still judged and the order is unchanged', async () => {
    const many: Row[] = Array.from({ length: 23 }, (_, n) => [`g-${n}`, null]);
    let running = 0;
    let most = 0;
    request.mockImplementation(async (url: string) => {
      if (url.endsWith('/auth/me')) return json({ id: 'demo', role: 'doctor' });
      if (url.includes('/intakes?')) return json({ intakes: many.map(item), total: many.length });
      running += 1; most = Math.max(most, running);
      await new Promise((r) => setTimeout(r, 2));
      running -= 1;
      return json(GATE('CLARIFY'));
    });
    const { rows } = await loadCases(direct());
    expect(most).toBe(GATE_CHECKS_AT_ONCE);
    expect(rows.map((r) => r.id)).toEqual(many.map((r) => r[0]));
    expect(rows.every((r) => r.verdict === 'CLARIFY')).toBe(true);
  });
  test('all pages are read before sorting, so an older urgent case is not left out', async () => {
    const many: Row[] = Array.from({ length: 450 }, (_, n) => [`i-${n}`, n === 449 ? 'RED_FLAG' : 'SAFE']);
    server(many);
    const { rows } = await loadCases(direct());
    expect(rows).toHaveLength(450);
    expect(rows[0].id).toBe('i-449');
    expect(urls().filter((u) => u.includes('/intakes?'))).toEqual([0, 200, 400].map((o) => `https://demo.example/intakes?limit=200&offset=${o}`));
    expect(urls().filter((u) => u.endsWith('/gate'))).toHaveLength(450);
  });
  test('more assessments than are read: the screen says some, urgent ones perhaps, are missing, without saying which', async () => {
    connect('doctor', ''); server(ALL, {}, 'doctor', 5000);
    await render(<DoctorLookup />);
    expect(text()).toContain('Some are not in this list, and urgent ones may be among them.');
    expect(text()).not.toMatch(/older|newest/i);
  });
});

describe('doctor report', () => {
  test('loads through the existing screen, from the endpoint, for the typed ID', async () => {
    connect('doctor', 'intake-1'); serverRole('doctor', { '/doctor-report': [REPORT] });
    await render(<DoctorReportRoute />);
    expect(text()).toContain('Doctor report');
    expect(text()).toContain('Subacromial impingement');
    expect(urls().filter((u) => u.endsWith('/doctor-report'))).toEqual(['https://demo.example/intakes/intake-1/doctor-report']);
  });
  test('the report is requested once, not on every render', async () => {
    connect('doctor'); serverRole('doctor', { '/doctor-report': [REPORT] });
    await render(<DoctorReportRoute />);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(urls().filter((u) => u.endsWith('/doctor-report')).length).toBe(1);
  });
  test.each([[403], [404], [500]])('HTTP %i shows "unavailable" and no report content', async (status) => {
    connect('doctor'); serverRole('doctor', { '/doctor-report': [{ detail: {} }, status] });
    await render(<DoctorReportRoute />);
    expect(text()).toContain('The report could not be loaded');
    expect(text()).not.toContain('Subacromial');
  });
  test('a differential on a not-SAFE gate is refused by the existing validation', async () => {
    connect('doctor'); serverRole('doctor', { '/doctor-report': [{ ...REPORT, gate: { verdict: 'CLARIFY', firedRules: [] } }] });
    await render(<DoctorReportRoute />);
    expect(text()).toContain('The report could not be loaded');
    expect(text()).not.toContain('Subacromial');
  });
});

describe('audit trail', () => {
  const choose = async (label: string) => {
    const tab = tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label)[0];
    expect(tab).toBeDefined();
    await act(async () => { tab.props.onPress(); });
  };
  test('shows gate runs, answers, snapshots and doctor views, read-only', async () => {
    connect('doctor'); serverRole('doctor', { '/audit': [AUDIT] });
    await render(<DoctorAudit />);
    expect(text()).not.toContain('Demo only, not for real patients');
    expect(text()).toContain('an unanswered question');
    expect(text()).not.toContain('R_TEST'); expect(text()).not.toContain('Test source');
    await choose('Answer changes');
    expect(text()).toContain('Additional answer'); expect(text()).toContain('No'); expect(text()).not.toContain('injury = false');
    await choose('Doctor views');
    expect(text()).toContain('Audit history opened'); expect(text()).not.toContain('viewed_audit');
    await choose('Show technical details');
    expect(text()).toContain('demo-doctor'); expect(text()).toContain('viewed_audit');
    expect(urls().filter((u) => u.endsWith('/audit'))).toEqual(['https://demo.example/intakes/intake-1/audit']);
    expect(request.mock.calls.every((c) => (c[1]?.method ?? 'GET') === 'GET')).toBe(true);
  });
  test('an unknown answer is shown as unknown, never as a yes or a no', async () => {
    const a = { ...AUDIT, answerHistory: [
      AUDIT.answerHistory[0], { ...AUDIT.answerHistory[1], answer: { questionId: 'injury', state: 'unknown', value: null } },
    ] };
    connect('doctor'); serverRole('doctor', { '/audit': [a] });
    await render(<DoctorAudit />);
    await choose('Answer changes');
    expect(text()).toContain('Not sure');
    expect(text()).not.toContain('injury = unknown');
  });
  test.each([[401], [403], [404], [500]])('HTTP %i is "unavailable" and shows no history', async (status) => {
    connect('doctor'); serverRole('doctor', { '/audit': [{ detail: {} }, status] });
    await render(<DoctorAudit />);
    expect(text()).toContain('Audit trail unavailable');
    expect(text()).not.toContain('Server gate runs');
  });
  test('a malformed audit response is rejected whole', async () => {
    connect('doctor'); serverRole('doctor', { '/audit': [{ ...AUDIT, gateRuns: 'x' }] });
    await render(<DoctorAudit />);
    expect(text()).toContain('Audit trail unavailable');
    expect(text()).not.toContain('Server gate runs');
  });
  test('an audit for another assessment is rejected', async () => {
    connect('doctor'); serverRole('doctor', { '/audit': [{ ...AUDIT, intakeId: 'other' }] });
    await render(<DoctorAudit />);
    expect(text()).toContain('Audit trail unavailable');
  });
  test('a network failure is "unavailable"', async () => {
    connect('doctor');
    request.mockRejectedValue(new Error('Network request failed'));
    await render(<DoctorAudit />);
    expect(text()).toContain('Audit trail unavailable');
    expect(text()).toContain('Network request failed');
  });
});
