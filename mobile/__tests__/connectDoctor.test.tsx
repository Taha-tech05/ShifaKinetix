// Connect to a doctor: the call is always there, only a danger sign offers sending the assessment, and nothing but the fixed message is
// sent. A conversation that does not exist yet (status null) is read as empty, not as a broken reply. Fictional data only.
import { act, create } from 'react-test-renderer';
import { parseChatPage } from '../src/care/chatApi';
import { ASK_DOCTOR_MESSAGE, ConnectDoctor } from '../src/care/ConnectDoctor';
import { setLanguage } from '../src/i18n';
import { ApiClient } from '../src/storage/apiClient';
import { CHAT_NOTICE, CHAT_PAGE, CHAT_REPLY, json } from './fixtures/careExamples';

const mockOpenAssessment = jest.fn(async (): Promise<string | null> => null);
jest.mock('../src/care/phoneAssessment', () => ({ openAssessmentId: () => mockOpenAssessment(), savedIntakeRegion: async () => 'knee', savedIntakeLevel: async () => null }));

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

beforeEach(() => { setLanguage('en'); mockOpenAssessment.mockReset().mockResolvedValue(null); });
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
  expect(JSON.parse((posts(f)[0][1] as { body: string }).body)).toEqual({ text: ASK_DOCTOR_MESSAGE, lang: 'en', region: 'knee' });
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

const press = async () => {
  await act(async () => { buttons('Send my answers to the doctor')[0].props.onPress(); });
  await flush();
};
const SENT = 'A doctor can now see your answers';
const listedPage = (status: string) => ({ ...CHAT_PAGE, intakeId: 'demo-1', status });

// Server behaviour seen on a temporary server: an uploaded red flag escalates in every region, but POST chat answers 409
// REGION_NOT_ENABLED outside the shoulder. GET chat works in every region.
test.each(['escalated', 'doctor_replied'])('an assessment already with the doctor (%s) is reported so, with nothing posted', async (status) => {
  const refused = () => json({ detail: { code: 'REGION_NOT_ENABLED', message: 'no' } }, 409);
  const f = jest.fn(async (_url: string, o?: { method?: string }) => (o?.method === 'POST' ? refused() : json(listedPage(status))));
  await render(client(f), true);
  await press();
  expect(posts(f)).toHaveLength(0);
  expect(dump()).toContain(SENT);
  expect(dump()).not.toContain('not available for this body area yet');
});

test('raised by an upload while the message was refused: checked again, then reported as with the doctor', async () => {
  let posted = false;
  const f = jest.fn(async (_url: string, o?: { method?: string }) => {
    if (o?.method === 'POST') { posted = true; return json({ detail: { code: 'REGION_NOT_ENABLED', message: 'no' } }, 409); }
    return json(posted ? listedPage('escalated') : NO_THREAD);
  });
  await render(client(f), true);
  await press();
  expect(dump()).toContain(SENT);
});

test('when the thread cannot be read, the message is still sent', async () => {
  const f = jest.fn(async (_url: string, o?: { method?: string }) => (o?.method === 'POST' ? json(ESCALATED) : json({}, 500)));
  await render(client(f), true);
  await press();
  expect(posts(f)).toHaveLength(1);
  expect(dump()).toContain(SENT);
});

test('the notice for a later message (no next step) counts as with the doctor', async () => {
  const f = server(() => json(CHAT_NOTICE));
  await render(client(f), true);
  await press();
  expect(dump()).toContain(SENT);
});

test('another assessment is open and has not arrived: the older one is neither sent nor reported as these answers', async () => {
  mockOpenAssessment.mockResolvedValue('newer-not-uploaded');
  const f = jest.fn(async () => json(listedPage('escalated')));
  await render(client(f), true);
  const before = f.mock.calls.length;
  await press();
  expect(f.mock.calls).toHaveLength(before);
  expect(dump()).toContain('have not reached the server yet');
  expect(dump()).not.toContain(SENT);
  expect(dump()).toContain('1122');
  expect(buttons('Send my answers to the doctor')).toHaveLength(1); // can be tried again after the upload
});

test('the open assessment is the one on the server: sent as usual', async () => {
  mockOpenAssessment.mockResolvedValue('demo-1');
  const f = server(() => json(ESCALATED));
  await render(client(f), true);
  await press();
  expect(dump()).toContain(SENT);
});

test('a reply that did not escalate is not reported as sent', async () => {
  const f = server(() => json(CHAT_REPLY));
  await render(client(f), true);
  await act(async () => { buttons('Send my answers to the doctor')[0].props.onPress(); });
  await flush();
  expect(dump()).toContain('not added to the doctor');
  expect(dump()).not.toContain('A doctor can now see your answers');
});

test('an unsent check-in: nothing is offered, posted or reported as sent, also for a thread already with the doctor', async () => {
  const f = jest.fn(async () => json(listedPage('escalated')));
  await act(async () => { tree = create(<ConnectDoctor api={client(f)} intakeId="demo-1" urgent named unsentCheckIn />); });
  await flush();
  expect(buttons('Send my answers to the doctor')).toHaveLength(0);
  expect(posts(f)).toHaveLength(0);
  expect(dump()).toContain('check-in has not reached the server');
  expect(dump()).not.toContain(SENT);
  expect(dump()).toContain('1122');
});

test('a named assessment is sent although a different one is open', async () => {
  mockOpenAssessment.mockResolvedValue('another-open-one');
  const f = server(() => json(ESCALATED));
  await act(async () => { tree = create(<ConnectDoctor api={client(f)} intakeId="demo-1" urgent named />); });
  await flush();
  await press();
  expect(posts(f)).toHaveLength(1);
  expect((posts(f)[0] as unknown as [string])[0]).toContain('/intakes/demo-1/chat');
  expect(dump()).toContain(SENT);
});
