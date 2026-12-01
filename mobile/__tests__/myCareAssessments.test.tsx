// My Care finds the patient's assessments again after a restart (GET /intakes). Fictional data only.
import { act, create } from 'react-test-renderer';
import { MyCareAssessments } from '../src/care/MyCareAssessments';
import { setLanguage } from '../src/i18n';
import { parseIntakeList } from '../src/server/intakeList';
import { ApiClient } from '../src/storage/apiClient';
import { json } from './fixtures/careExamples';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const item = (intakeId: string, threadStatus: string | null, region = 'knee', day = '2026-11-29') =>
  ({ intakeId, region, createdAt: `${day}T10:00:00+00:00`, lastGateVerdict: 'RED_FLAG', threadStatus });
const pageFor = (id: string) => ({ intakeId: id, status: 'open', lastId: 1, moreAvailable: false, doctorReplied: false, lastDoctorMessageId: null,
  lastDoctorMessageAt: null, messages: [{ id: 1, role: 'patient', kind: 'message', text: `words of ${id}`, meta: {}, at: '2026-11-29T10:00:00Z' }] });

let list: () => Response;
const f = jest.fn(async (url: string) => (url.includes('/intakes?') ? list() : json(pageFor(/intakes\/([^/]+)\/chat/.exec(url)![1]))));
const api = () => new ApiClient('https://demo.example', 'tok', f as unknown as typeof fetch, false, 200);
let tree: ReturnType<typeof create>;
const dump = () => JSON.stringify(tree.toJSON());
const asked = () => f.mock.calls.map((c) => c[0].replace('https://demo.example', ''));
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const button = (start: string) => tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && String(n.props.accessibilityLabel).startsWith(start))[0];
async function render(over: Partial<Parameters<typeof MyCareAssessments>[0]> = {}) {
  const client = api();
  await act(async () => { tree = create(<MyCareAssessments api={client} recentId={null} shared={false} focused {...over} />); });
  await flush();
  await flush();
}

beforeEach(() => { setLanguage('en'); f.mockClear(); list = () => json({ intakes: [item('new-quiet', null), item('older-doctor', 'doctor_replied', 'neck', '2026-11-20')], total: 2 }); });
afterEach(() => act(() => tree.unmount()));

test('after a restart (nothing sent in this run) the newest assessment with a conversation is opened', async () => {
  await render();
  expect(dump()).toContain('words of older-doctor');
  expect(asked()).toContain('/intakes?limit=200&offset=0');
  expect(asked().some((u) => u.includes('new-quiet/chat'))).toBe(false);
  expect(button('Knee · 2026-11-29')).toBeDefined(); // the newest one has no conversation and can still be opened
  expect(dump()).not.toContain('RED_FLAG'); // no verdict is shown from the list
});

test('the assessment just sent opens first, and an older conversation can be chosen, without keeping the other one\'s messages', async () => {
  await render({ recentId: 'new-quiet' });
  expect(dump()).toContain('words of new-quiet');
  await act(async () => { button('Neck · 2026-11-20 · Doctor replied').props.onPress(); });
  await flush();
  expect(dump()).toContain('words of older-doctor');
  expect(dump()).not.toContain('words of new-quiet');
});

test('the shared demo account never asks for the list: it holds other phones\' assessments', async () => {
  await render({ shared: true, recentId: 'new-quiet' });
  expect(asked().some((u) => u.includes('/intakes?'))).toBe(false);
  expect(dump()).toContain('words of new-quiet');
  expect(dump()).not.toContain('older-doctor');
});

test('a list that cannot be loaded is never reported as "no assessment"', async () => {
  list = () => json({}, 503);
  await render();
  expect(dump()).toContain('could not be reached');
  expect(dump()).not.toContain('no saved assessment');
});

test('with an assessment just sent, a failed list still shows it and says older ones are missing', async () => {
  list = () => json({}, 503);
  await render({ recentId: 'new-quiet' });
  expect(dump()).toContain('words of new-quiet');
  expect(dump()).toContain('earlier assessments could not be loaded');
});

test('a failed list can be tried again, with nothing else on the screen and also beside the assessment just sent', async () => {
  for (const recentId of [null, 'new-quiet']) {
    const good = list;
    list = () => json({}, 503);
    await render({ recentId });
    list = good;
    await act(async () => { button('Try again').props.onPress(); });
    await flush();
    await flush();
    expect(button('Neck · 2026-11-20')).toBeDefined();
    expect(button('Try again')).toBeUndefined();
    act(() => tree.unmount());
  }
  await render();
});

test('two assessments of one area on one day show their times, and the end of the id if the minute is shared too', async () => {
  const at = (id: string, time: string) => ({ ...item(id, 'open'), createdAt: `2026-11-29T${time}+00:00` });
  list = () => json({ intakes: [at('aa-1111', '15:30:00'), at('bb-2222', '10:00:05'), at('cc-3333', '10:00:40')], total: 3 });
  await render();
  expect(button('Knee · 2026-11-29 · 15:30 UTC')).toBeDefined();
  expect(button('Knee · 2026-11-29 · 10:00 UTC · …2222')).toBeDefined();
  expect(button('Knee · 2026-11-29 · 10:00 UTC · …3333')).toBeDefined();
});

test('an account with no assessments says so', async () => {
  list = () => json({ intakes: [], total: 0 });
  await render();
  expect(dump()).toContain('no saved assessment sent to the server');
});

test('a patient list that names a patient is refused whole', () => {
  const named = { intakes: [{ ...item('a', null), patientName: 'Someone' }], total: 1 };
  expect(() => parseIntakeList(named, 'patient')).toThrow();
  expect(parseIntakeList(named, 'doctor').intakes).toHaveLength(1);
});

test.each([
  [{ intakes: [{ ...item('a', null), lastGateVerdict: 'OK' }], total: 1 }], [{ intakes: [{ ...item('a', 'closed') }], total: 1 }],
  [{ intakes: [{ ...item('a', null), differential: [] }], total: 1 }], [{ intakes: [], total: -1 }], [{ intakes: {}, total: 0 }], [null],
])('a malformed list is refused %#', (bad) => expect(() => parseIntakeList(bad, 'doctor')).toThrow());

test('an assessment sent after an older one was picked opens by itself', async () => {
  const client = api();
  const view = (recentId: string | null) => <MyCareAssessments api={client} recentId={recentId} shared={false} focused />;
  await act(async () => { tree = create(view(null)); });
  await flush();
  await flush();
  await act(async () => { button('Knee · 2026-11-29').props.onPress(); });
  await act(async () => { button('Neck · 2026-11-20').props.onPress(); });
  await flush();
  expect(dump()).toContain('words of older-doctor');
  await act(async () => { tree.update(view('just-sent')); });
  await flush();
  await flush();
  expect(dump()).toContain('words of just-sent');
  expect(dump()).not.toContain('words of older-doctor');
});
