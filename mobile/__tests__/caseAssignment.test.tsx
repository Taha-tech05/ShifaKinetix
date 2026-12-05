// The doctor's Take and Acknowledge (SD-4): buttons only when the server says they apply; opening is never an Acknowledge.
// Fictional data only.
import { act, create } from 'react-test-renderer';
import { CaseAssignment, assignmentLine } from '../src/doctor/CaseAssignment';
import { parseDoctorAssignment } from '../src/doctor/caseAssignmentApi';
import { setLanguage, t } from '../src/i18n';
import { ApiClient } from '../src/storage/apiClient';
import { json } from './fixtures/careExamples';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const base = { intakeId: 'c1', choice: 'any', doctorId: null, assignedToYou: false, canTake: true, acknowledgedAt: null, canAcknowledge: false, openToAll: false };
let calls: string[];
let replies: Record<string, () => Response>;
const api = new ApiClient('https://demo.example', 'tok', (async (url: string, init?: RequestInit) => {
  const key = `${init?.method ?? 'GET'} ${url.replace('https://demo.example', '')}`;
  calls.push(key);
  return (replies[key] ?? (() => json({ detail: 'x' }, 500)))();
}) as unknown as typeof fetch, false, 200);

let tree: ReturnType<typeof create>;
const dump = () => JSON.stringify(tree.toJSON());
const button = (label: string) => tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label);
const render = async () => { await act(async () => { tree = create(<CaseAssignment api={api} intakeId="c1" />); }); await act(async () => { await Promise.resolve(); }); };

beforeEach(() => { setLanguage('en'); calls = []; replies = { 'GET /intakes/c1/assignment': () => json(base) }; });
afterEach(() => act(() => tree.unmount()));

test('an offered case has Take; opening it sends nothing else', async () => {
  await render();
  expect(dump()).toContain(t('doctorCase.offered'));
  expect(button(t('doctorCase.take'))).toHaveLength(1);
  expect(button(t('doctorCase.acknowledge'))).toHaveLength(0);
  expect(calls).toEqual(['GET /intakes/c1/assignment']);
});

test('Take posts once and shows the server\'s new state', async () => {
  replies['POST /doctor/cases/c1/take'] = () => json({ ...base, assignedToYou: true, canTake: false });
  await render();
  await act(async () => { button(t('doctorCase.take'))[0].props.onPress(); });
  expect(calls).toContain('POST /doctor/cases/c1/take');
  expect(dump()).toContain(t('doctorCase.yours'));
  expect(button(t('doctorCase.take'))).toHaveLength(0);
});

test('Acknowledge only when the server allows it, with the note that opening is not one', async () => {
  replies['GET /intakes/c1/assignment'] = () => json({ ...base, choice: 'doctor', doctorId: 'me', assignedToYou: true, canTake: false, canAcknowledge: true });
  replies['POST /doctor/cases/c1/acknowledge'] = () => json({ ...base, choice: 'doctor', doctorId: 'me', assignedToYou: true, canTake: false, acknowledgedAt: '2026-12-02T10:00:00Z' });
  await render();
  expect(dump()).toContain('Opening the case is not an acknowledgement');
  await act(async () => { button(t('doctorCase.acknowledge'))[0].props.onPress(); });
  expect(calls).toContain('POST /doctor/cases/c1/acknowledge');
  expect(dump()).toContain(t('doctorCase.acknowledged'));
  expect(button(t('doctorCase.acknowledge'))).toHaveLength(0);
});

test('a refused tap says so and reloads; shown-to-all is said', async () => {
  replies['GET /intakes/c1/assignment'] = () => json({ ...base, openToAll: true });
  replies['POST /doctor/cases/c1/take'] = () => json({ detail: { code: 'ALREADY_TAKEN' } }, 409);
  await render();
  expect(dump()).toContain(t('doctorCase.openToAll'));
  await act(async () => { button(t('doctorCase.take'))[0].props.onPress(); });
  expect(dump()).toContain(t('doctorCase.alreadyTaken')); // the server's own reason, in plain words
  expect(calls.filter((c) => c === 'GET /intakes/c1/assignment')).toHaveLength(2);
});

test('a refusal with no known reason says the general line and reloads', async () => {
  replies['GET /intakes/c1/assignment'] = () => json({ ...base, openToAll: true });
  replies['POST /doctor/cases/c1/take'] = () => json({ detail: { code: 'SOMETHING_ELSE' } }, 409);
  await render();
  await act(async () => { button(t('doctorCase.take'))[0].props.onPress(); });
  expect(dump()).toContain(t('doctorCase.actionFailed'));
  expect(calls.filter((c) => c === 'GET /intakes/c1/assignment')).toHaveLength(2);
});

test('a load failure shows a plain line and no buttons', async () => {
  replies = {};
  await render();
  expect(dump()).toContain(t('doctorCase.failed'));
  expect(button(t('doctorCase.take'))).toHaveLength(0);
});

test('the parser refuses a wrong shape and the line names the right state', () => {
  expect(() => parseDoctorAssignment({ ...base, canTake: 'yes' }, 'c1')).toThrow();
  expect(() => parseDoctorAssignment({ ...base, intakeId: 'other' }, 'c1')).toThrow();
  const a = parseDoctorAssignment({ ...base, extra: 1 }, 'c1');
  expect(assignmentLine(a)).toBe('doctorCase.offered');
  expect(assignmentLine({ ...a, canTake: false, choice: null })).toBe('doctorCase.unassigned');
  expect(assignmentLine({ ...a, canTake: false, choice: 'doctor' })).toBe('doctorCase.other');
});
