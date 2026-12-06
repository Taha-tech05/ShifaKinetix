// My Care finds the patient's assessments again after a restart (GET /intakes). Fictional data only.
import { act, create } from 'react-test-renderer';
import { MyCareAssessments } from '../src/care/MyCareAssessments';
import { useReplyWatch } from '../src/care/replyWatch';
import { setLanguage } from '../src/i18n';
import { parseIntakeList } from '../src/server/intakeList';
import { ApiClient } from '../src/storage/apiClient';
import { json } from './fixtures/careExamples';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const item = (intakeId: string, threadStatus: string | null, region = 'knee', day = '2026-11-29') =>
  ({ intakeId, region, createdAt: `${day}T10:00:00+00:00`, lastGateVerdict: 'RED_FLAG', threadStatus });
// the newest doctor reply per assessment, for the 'new reply' marks (none unless a test sets one)
let replies: Record<string, number> = {};
// the patient's words here are a message to the doctor (`to`): the AI chat on the same assessment is not part of this conversation
const pageFor = (id: string) => ({ intakeId: id, status: 'open', lastId: replies[id] ?? 1, moreAvailable: false, doctorReplied: id in replies,
  lastDoctorMessageId: replies[id] ?? null, lastDoctorMessageAt: id in replies ? '2026-11-29T11:00:00Z' : null,
  messages: [{ id: 1, role: 'patient', kind: 'message', text: `words of ${id}`, meta: { to: 'doctor' }, at: '2026-11-29T10:00:00Z' },
    ...(id in replies ? [{ id: replies[id], role: 'doctor', kind: 'reply', text: `reply for ${id}`, meta: {}, at: '2026-11-29T11:00:00Z' }] : [])] });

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

beforeEach(() => { setLanguage('en'); f.mockClear(); replies = {}; useReplyWatch.setState({ latest: {}, seen: {} }); list = () => json({ intakes: [item('new-quiet', null), item('older-doctor', 'doctor_replied', 'neck', '2026-11-20')], total: 2 }); });
afterEach(() => act(() => tree.unmount()));

test('after a restart My Care opens the conversation list without opening a thread', async () => {
  await render();
  expect(dump()).not.toContain('words of older-doctor');
  expect(asked()).toContain('/intakes?limit=200&offset=0');
  expect(asked().some((u) => u.includes('new-quiet/chat'))).toBe(false);
  await act(async () => { button('Neck').props.onPress(); });
  await flush();
  expect(dump()).toContain('words of older-doctor');
  await act(async () => { button('Back to chats').props.onPress(); }); // the open thread replaces the list (cards, Taha 2026-12-05)
  expect(button('Knee · 2026-11-29')).toBeDefined(); // the newest one has no conversation and can still be opened
  expect(dump()).not.toContain('RED_FLAG'); // no verdict is shown from the list
});

test('the assessment list opens a selected thread explicitly', async () => {
  await render({ recentId: 'new-quiet' });
  expect(dump()).not.toContain('words of new-quiet');
  await act(async () => { button('Knee').props.onPress(); });
  await flush();
  expect(dump()).toContain('words of new-quiet');
  await act(async () => { button('Back to chats').props.onPress(); }); // the open thread replaces the list (cards, Taha 2026-12-05)
  await act(async () => { button('Neck · 2026-11-20 · Doctor replied').props.onPress(); });
  await flush();
  expect(dump()).toContain('words of older-doctor');
  expect(dump()).not.toContain('words of new-quiet');
});

test('the shared demo account lists only the assessments saved on this phone (Taha, 2026-12-05)', async () => {
  await render({ shared: true, isOnThisPhone: async (id) => id === 'new-quiet' });
  expect(asked()).toContain('/intakes?limit=200&offset=0');
  expect(button('Knee · 2026-11-29')).toBeDefined();
  expect(button('Neck')).toBeUndefined(); // another phone's assessment on the shared account is never shown
  expect(dump()).not.toContain('words of new-quiet');
  await act(async () => { button('Knee').props.onPress(); });
  await flush();
  expect(dump()).toContain('words of new-quiet');
  expect(dump()).not.toContain('older-doctor');
});

test('My Care is a list of consultation cards: area, date and a status; a card opens its thread with the report pinned first', async () => {
  const at = (id: string, careStatus: string, region: string, day: string) => ({ ...item(id, null, region, day), careStatus });
  list = () => json({ intakes: [at('c-due', 'follow_up_due', 'knee', '2026-12-04'), at('c-wait', 'waiting_doctor', 'hip', '2026-12-03'),
    at('c-rep', 'doctor_replied', 'neck', '2026-12-02'), at('c-closed', 'closed', 'ankle', '2026-12-01'), at('c-none', 'not_sent', 'wrist', '2026-11-30')], total: 5 });
  await render();
  expect(dump()).toContain('Your consultations');
  for (const label of ['Knee · 2026-12-04 · Follow-up due', 'Hip · 2026-12-03 · Waiting for doctor', 'Neck · 2026-12-02 · Doctor replied',
    'Ankle · 2026-12-01 · Closed', 'Wrist and hand · 2026-11-30 · Not sent to a doctor']) expect(button(label)).toBeDefined();
  expect(dump()).not.toContain('How are you feeling'); // the check-in is inside a thread, never the page itself
  expect(asked().some((u) => u.includes('/chat'))).toBe(false); // nothing opened until a card is tapped
  await act(async () => { button('Neck').props.onPress(); });
  await flush();
  expect(dump()).not.toContain('Consultation report'); // the report is behind its own button
  await act(async () => { button('Report and history').props.onPress(); });
  const shown = dump();
  expect(shown.indexOf('Consultation report')).toBeGreaterThanOrEqual(0);
  expect(shown.indexOf('Consultation report')).toBeLessThan(shown.indexOf('words of c-rep')); // the report is pinned above the conversation
  expect(button('Knee')).toBeUndefined(); // the list is replaced by the thread
  await act(async () => { button('Back to chats').props.onPress(); });
  expect(button('Knee · 2026-12-04 · Follow-up due')).toBeDefined();
});

test('an older server without careStatus: the status comes from the thread', async () => {
  await render();
  expect(button('Neck · 2026-11-20 · Doctor replied')).toBeDefined();
  expect(button('Knee · 2026-11-29 · Not sent to a doctor')).toBeDefined();
});

test('a route param opens that consultation directly', async () => {
  await render({ initialIntakeId: 'older-doctor' });
  expect(dump()).toContain('words of older-doctor');
  expect(button('Back to chats')).toBeDefined();
});

test('a list that cannot be loaded is never reported as "no assessment"', async () => {
  list = () => json({}, 503);
  await render();
  expect(dump()).toContain('Could not load your earlier assessments');
  expect(dump()).not.toContain('no saved assessment');
});

test('with an assessment just sent, a failed list still shows it and says older ones are missing', async () => {
  list = () => json({}, 503);
  await render({ recentId: 'new-quiet' });
  expect(dump()).not.toContain('words of new-quiet');
  expect(button('Latest assessment')).toBeDefined();
  expect(dump()).toContain('Could not load your earlier assessments');
});

test('a failed list can be tried again, with nothing else on the screen and also beside the assessment just sent', async () => {
  for (const recentId of [null, 'new-quiet']) {
    const good = list;
    list = () => json({}, 503);
    await render({ recentId });
    list = good;
    await act(async () => { button('Retry').props.onPress(); });
    await flush();
    await flush();
    expect(button('Neck · 2026-11-20')).toBeDefined();
    expect(button('Retry')).toBeUndefined();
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
  [{ intakes: [{ ...item('a', null), careStatus: 'waiting_doctor' }], total: 1 }], // careStatus is for the patient's own list only
])('a malformed list is refused %#', (bad) => expect(() => parseIntakeList(bad, 'doctor')).toThrow());

test('a patient list accepts only the known care statuses', () => {
  expect(parseIntakeList({ intakes: [{ ...item('a', null), careStatus: 'closed' }], total: 1 }, 'patient').intakes[0].careStatus).toBe('closed');
  expect(() => parseIntakeList({ intakes: [{ ...item('a', null), careStatus: 'diagnosed' }], total: 1 }, 'patient')).toThrow();
});

test('a newly sent assessment is listed first after a previous thread was selected', async () => {
  const client = api();
  const view = (recentId: string | null) => <MyCareAssessments api={client} recentId={recentId} shared={false} focused />;
  await act(async () => { tree = create(view(null)); });
  await flush();
  await flush();
  await act(async () => { button('Knee · 2026-11-29').props.onPress(); });
  await act(async () => { button('Back to chats').props.onPress(); }); // the open thread replaces the list (cards, Taha 2026-12-05)
  await act(async () => { button('Neck · 2026-11-20').props.onPress(); });
  await flush();
  expect(dump()).toContain('words of older-doctor');
  await act(async () => { tree.update(view('just-sent')); });
  await flush();
  await flush();
  expect(dump()).not.toContain('words of just-sent');
  expect(dump()).not.toContain('words of older-doctor');
  expect(button('Latest assessment')).toBeDefined();
});

test('a doctor reply not opened yet marks its card (Taha, 2026-12-05); opening the conversation clears the mark', async () => {
  replies = { 'older-doctor': 7 };
  await render();
  expect(tree.root.findAll((n) => n.props.testID === 'new-reply-older-doctor')).not.toHaveLength(0);
  expect(button('Neck · 2026-11-20 · Doctor replied · New reply from your doctor')).toBeDefined();
  expect(dump()).not.toContain('reply for older-doctor'); // only marked: nothing of the reply is shown on the list
  expect(tree.root.findAll((n) => n.props.testID === 'new-reply-new-quiet')).toHaveLength(0);
  await act(async () => { button('Neck').props.onPress(); });
  await flush();
  expect(dump()).toContain('reply for older-doctor');
  await act(async () => { button('Back to chats').props.onPress(); });
  expect(tree.root.findAll((n) => n.props.testID === 'new-reply-older-doctor')).toHaveLength(0);
  expect(button('Neck · 2026-11-20 · Doctor replied · New reply')).toBeUndefined();
});
