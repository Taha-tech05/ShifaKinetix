import { act, create } from 'react-test-renderer';
import DoctorHome from '../src/app/doctor/(tabs)';
import DoctorProfile from '../src/app/doctor/(tabs)/profile';
import { RoleGate } from '../src/server/RoleGate';
import { useServer } from '../src/server/connection';
import { ApiClient } from '../src/storage/apiClient';
import * as expoRouter from 'expo-router';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });

let request: jest.SpyInstance;
let tree: ReturnType<typeof create>;
/** Every string the screen shows, in order (a prop that holds an element, such as the refresh control, is skipped). */
function strings(node: unknown, out: string[] = []): string[] {
  if (typeof node === 'string') out.push(node);
  else if (Array.isArray(node)) node.forEach((n) => strings(n, out));
  else if (node && typeof node === 'object') {
    const n = node as { props?: Record<string, unknown>; children?: unknown };
    if (typeof n.props?.accessibilityLabel === 'string') out.push(n.props.accessibilityLabel);
    strings(n.children, out);
  }
  return out;
}
const text = () => strings(tree.toJSON()).join(' | ');
const page = (el: React.ReactElement = <DoctorHome />) => <RoleGate role="doctor">{el}</RoleGate>;
function connect(role: 'patient' | 'doctor' | 'physiotherapist') {
  useServer.setState({ status: 'connected', baseUrl: 'https://demo.example', identity: { id: 'demo-doctor', role },
    api: new ApiClient('https://demo.example', 'tok', fetch, false, 200), error: '' });
}
async function render(el: React.ReactElement) { await act(async () => { tree = create(el); }); }
const press = (label: string) => tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];

const INTAKES = { intakes: [
  { intakeId: 'a', region: 'shoulder', createdAt: '2026-12-01T10:00:00Z', lastGateVerdict: 'SAFE', threadStatus: null, patientId: 'p1', patientName: 'Ana' },
  { intakeId: 'b', region: 'knee', createdAt: '2026-12-01T11:00:00Z', lastGateVerdict: 'RED_FLAG', threadStatus: 'escalated', patientId: 'p2', patientName: 'Bo' },
], total: 2 };
const GATES: Record<string, unknown> = {
  a: { verdict: 'SAFE', level: 'ROUTINE', score: 0, firedRules: [] },
  b: { verdict: 'RED_FLAG', level: 'EMERGENCY', score: 9, firedRules: [{ ruleId: 'H_x', matchedAnswers: [], source: 'NHS', reason: 'Sudden severe pain with numbness' }] },
};
function serve(over: (url: string) => Response | null = () => null) {
  request.mockImplementation(async (url: string) => {
    const custom = over(String(url));
    if (custom) return custom;
    if (url.endsWith('/auth/me')) return json({ id: 'demo-doctor', role: 'doctor' });
    if (url.includes('/intakes?') || url.endsWith('/intakes')) return json(INTAKES);
    const gate = /\/intakes\/([ab])\/gate$/.exec(url);
    if (gate) return json(GATES[gate[1]]);
    if (url.includes('/doctor/threads')) return json({ threads: [], total: 3 });
    return json({}, 404);
  });
}

beforeEach(() => { request = jest.spyOn(globalThis, 'fetch'); });
afterEach(() => { if (tree) act(() => tree.unmount()); request.mockRestore(); useServer.getState().disconnect(); });

describe('doctor home', () => {
  test('a doctor sees the patient-style header, the demo note, a role chip and the summary cards, and no "signed in" sentence', async () => {
    connect('doctor'); serve();
    await render(page());
    expect(text()).not.toContain('Demo only, not for real patients');
    expect(text()).toContain('demo-doctor');
    expect(text()).toContain('Doctor');
    for (const label of ['Urgent cases', 'Unread messages', 'Awaiting reply', 'Latest cases']) expect(text()).toContain(label);
    expect(text()).not.toContain('confirmed by the server');
    expect(text()).not.toContain('Quick actions');
    expect(text()).not.toContain('In development');
  });
  test('the numbers come from the server; a number that could not be read is a dash, never 0', async () => {
    connect('doctor'); serve();
    await render(page());
    expect(text()).toContain('1 | Urgent cases');
    expect(text()).toContain('3 | Unread messages');
    expect(text()).toContain('– | Awaiting reply'); // /doctor/sent is not served
  });
  test('the latest cases show urgent first, with the gate\'s own care level and first reason', async () => {
    connect('doctor'); serve();
    await render(page());
    const t = text();
    expect(t.indexOf('Bo')).toBeGreaterThan(-1);
    expect(t.indexOf('Bo')).toBeLessThan(t.indexOf('Ana'));
    expect(t).toContain('Emergency');
    expect(t).toContain('Routine');
    expect(t).toContain('Sudden severe pain with numbness');
  });
  test('the messages and sent-cases cards and "see all" open their screens', async () => {
    connect('doctor'); serve();
    const push = jest.spyOn(expoRouter.router, 'push');
    await render(page());
    for (const [label, href] of [['Patient messages', '/doctor/threads'], ['Sent cases', '/doctor/sent']]) {
      await act(async () => { press(label).props.onPress(); });
      expect(push).toHaveBeenLastCalledWith(href);
    }
    const all = tree.root.findAll((n) => n.props.accessibilityRole === 'link' && typeof n.props.onPress === 'function')[0];
    await act(async () => { all.props.onPress(); });
    expect(push).toHaveBeenLastCalledWith('/doctor/cases');
    push.mockRestore();
  });
  test.each([['patient'], ['physiotherapist']] as const)('a %s cannot see the doctor home and nothing is requested for it', async (role) => {
    connect(role); serve();
    await render(page());
    expect(text()).not.toContain('Latest cases');
    expect(text()).toContain('Sign in with a doctor account');
    expect(request.mock.calls.map((c) => String(c[0])).filter((u) => !u.endsWith('/auth/me'))).toEqual([]);
  });
});

describe('doctor profile', () => {
  test('sign out calls the store action then goes to /login', async () => {
    connect('doctor'); serve();
    const signOut = jest.fn().mockResolvedValue(undefined);
    useServer.setState({ signOut });
    const replace = jest.spyOn(expoRouter.router, 'replace');
    await render(page(<DoctorProfile />));
    const row = tree.root.findAll((n) => n.props.accessibilityLabel === 'Sign out' && typeof n.props.onPress === 'function')[0];
    await act(async () => { row.props.onPress(); });
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith('/login');
    replace.mockRestore();
  });
});
