// Connect to a doctor: the call is always there, only a danger sign offers sending the assessment, and nothing but the fixed message is
// sent. A conversation that does not exist yet (status null) is read as empty, not as a broken reply. Fictional data only.
import { act, create } from 'react-test-renderer';
import { parseChatPage } from '../src/care/chatApi';
import { ASK_DOCTOR_MESSAGE, ConnectDoctor } from '../src/care/ConnectDoctor';
import { setLanguage } from '../src/i18n';
import { ApiClient } from '../src/storage/apiClient';
import { CHAT_REPLY, json } from './fixtures/careExamples';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NO_THREAD = { intakeId: 'demo-1', status: null, messages: [], lastId: 0, moreAvailable: false, doctorReplied: false, lastDoctorMessageId: null, lastDoctorMessageAt: null };
const ESCALATED = { ...CHAT_REPLY, threadStatus: 'escalated', escalated: true, reply: { text: 'Please talk to a doctor.', kind: 'escalation' }, gate: { verdict: 'RED_FLAG', level: 'URGENT' } };

const client = (fn: jest.Mock) => new ApiClient('https://demo.example', 'tok', fn as unknown as typeof fetch, false, 200);
const server = (post: () => Response) => jest.fn(async (_url: string, o?: { method?: string }) => (o?.method === 'POST' ? post() : json(NO_THREAD)));

let tree: ReturnType<typeof create>;
const dump = () => JSON.stringify(tree.toJSON());
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const buttons = (label: string) => tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label);
async function render(api: ApiClient | null, urgent: boolean, intakeId: string | null = 'demo-1') {
  await act(async () => { tree = create(<ConnectDoctor api={api} intakeId={intakeId} urgent={urgent} />); });
  await flush();
}
const posts = (f: jest.Mock) => f.mock.calls.filter((c) => (c[1] as { method?: string } | undefined)?.method === 'POST');

beforeEach(() => setLanguage('en'));
afterEach(() => act(() => tree.unmount()));

test('a conversation that does not exist yet is an empty one, not a malformed reply', async () => {
  expect(parseChatPage(NO_THREAD).status).toBeNull();
  expect(() => parseChatPage({ ...NO_THREAD, status: 'closed' })).toThrow();
  await render(client(server(() => json(ESCALATED))), false);
  expect(dump()).toContain('No reply from a doctor yet.');
  expect(dump()).not.toContain('not in the expected form');
});

test('without a server there is still the emergency call, and nothing is offered that cannot work', async () => {
  await render(null, true, null);
  expect(dump()).toContain('1122');
  expect(buttons('Send my answers to the doctor')).toHaveLength(0);
});

test('with no danger sign nothing is sent from this screen', async () => {
  const f = server(() => json(ESCALATED));
  await render(client(f), false);
  expect(buttons('Send my answers to the doctor')).toHaveLength(0);
  expect(posts(f)).toHaveLength(0);
});

test('after a danger sign, one tap sends only the fixed message, once', async () => {
  const f = server(() => json(ESCALATED));
  await render(client(f), true);
  expect(dump()).toContain('1122');
  expect(posts(f)).toHaveLength(0); // nothing goes out until the patient asks
  await act(async () => { buttons('Send my answers to the doctor')[0].props.onPress(); });
  await flush();
  expect(posts(f)).toHaveLength(1);
  expect(JSON.parse((posts(f)[0][1] as { body: string }).body)).toEqual({ text: ASK_DOCTOR_MESSAGE, lang: 'en' });
  expect(dump()).toContain('A doctor can now see your answers');
  expect(buttons('Send my answers to the doctor')).toHaveLength(0);
  expect(dump()).not.toContain(ESCALATED.reply.text); // no assistant text on this screen
});

test('an area the server has not switched on says so and keeps the call', async () => {
  const f = server(() => json({ detail: { code: 'REGION_NOT_ENABLED', message: 'no' } }, 409));
  await render(client(f), true);
  await act(async () => { buttons('Send my answers to the doctor')[0].props.onPress(); });
  await flush();
  expect(dump()).toContain('not available for this body area yet');
  expect(dump()).toContain('1122');
});

test('a reply that did not escalate is not reported as sent', async () => {
  const f = server(() => json(CHAT_REPLY));
  await render(client(f), true);
  await act(async () => { buttons('Send my answers to the doctor')[0].props.onPress(); });
  await flush();
  expect(dump()).toContain('not added to the doctor');
  expect(dump()).not.toContain('A doctor can now see your answers');
});
