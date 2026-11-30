// Follow-up check-in screen: the real banks and the real phone gate. Only the server and the id are replaced. Fictional data only.
import { act, create } from 'react-test-renderer';
import { CheckIn } from '../src/care/CheckIn';
import { checkInQuestions, parseCheckIn } from '../src/care/checkInApi';
import { bankFor } from '../src/gate/evaluate';
import { setLanguage, t } from '../src/i18n';
import * as expoRouter from 'expo-router';
import { clearCheckInStops, useCheckInStops } from '../src/server/checkInStops';
import { REGION_KEYS } from '../src/regions/registry';
import { useServerStops } from '../src/server/serverStop';
import { ApiClient } from '../src/storage/apiClient';
import { json } from './fixtures/careExamples';

jest.mock('expo-crypto', () => ({ randomUUID: () => 'check-1' }));
const mockLog = jest.fn(async (_intakeId: string, _record: Record<string, unknown>) => undefined);
jest.mock('../src/storage/nativeStore', () => ({ openIntakeStore: async () => ({ logCheckInStop: mockLog }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const reply = (verdict: 'SAFE' | 'CLARIFY' | 'RED_FLAG', over: Record<string, unknown> = {}) => ({ status: 'stored', checkInId: 'check-1',
  gate: { verdict, level: null }, escalated: verdict === 'RED_FLAG', threadStatus: verdict === 'RED_FLAG' ? 'escalated' : 'open',
  message: 'fixed', askAgain: [], ...over });
let server: () => Response;
const f = jest.fn(async (_url: string, _o?: { body?: string }) => server());
const api = () => new ApiClient('https://demo.example', 'tok', f as unknown as typeof fetch, false, 200);
let tree: ReturnType<typeof create>;
const dump = () => JSON.stringify(tree.toJSON());
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const press = async (label: string) => {
  const b = tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label)[0];
  if (!b) throw new Error(`no button ${label}`);
  await act(async () => { b.props.onPress(); });
  await flush();
};
const sent = () => f.mock.calls.map((c) => JSON.parse(c[1]!.body!));
const ASKED = checkInQuestions('shoulder');
async function open(region = 'shoulder') {
  await act(async () => { tree = create(<CheckIn api={api()} intakeId="a-1" region={region} />); });
  await press(t('checkIn.same'));
}
const allNo = async () => { for (let i = 0; i < ASKED.length; i++) await press(t('answer.no')); };

beforeEach(() => { setLanguage('en'); f.mockClear(); mockLog.mockReset().mockResolvedValue(undefined); clearCheckInStops(); useServerStops.setState({ stops: {} }); server = () => json(reply('SAFE')); });
afterEach(() => { if (tree) act(() => tree.unmount()); });

test('every region asks only its own always-asked hard-stop questions, all of them yes/no or choice', () => {
  for (const key of REGION_KEYS) {
    const asked = checkInQuestions(key);
    expect(asked.length).toBeGreaterThan(0);
    for (const q of asked) {
      expect(bankFor(key)!.questions).toContain(q);
      expect(['yesno', 'choice']).toContain(q.type);
    }
  }
});

test('all low-risk answers: sent once with no typed note, and calm only because the server said so', async () => {
  await open();
  expect(dump()).toContain(ASKED[0].wording);
  expect(dump()).not.toContain('Skip');
  await allNo();
  expect(sent()).toEqual([{ checkInId: 'check-1', status: 'same',
    answers: ASKED.map((q) => ({ questionId: q.questionId, type: q.type, value: false, state: 'answered' })) }]);
  expect(dump()).toContain(t('checkIn.noWarning'));
});

test('a danger answer is urgent at once, from the phone gate, even when the server cannot be reached', async () => {
  server = () => { throw new TypeError('Network request failed'); };
  await open();
  await press(t('answer.yes'));
  expect(dump()).toContain(t('urgent.title'));
  expect(dump()).toContain('1122');
  expect(dump()).toContain(t('checkIn.notSent'));
  expect(dump()).not.toContain(t('checkIn.noWarning'));
  expect(dump()).not.toContain(ASKED[1].wording); // no further question
});

test('a server SAFE never softens the phone\'s urgent result', async () => {
  await open();
  await press(t('answer.yes'));
  expect(dump()).toContain(t('urgent.title'));
  expect(dump()).not.toContain(t('checkIn.noWarning'));
});

test('a server red flag is urgent although these answers were calm, and it stops the assessment\'s other screens', async () => {
  server = () => json(reply('RED_FLAG'));
  await open();
  await allNo();
  expect(dump()).toContain(t('urgent.title'));
  expect(useServerStops.getState().stops['a-1']?.verdict).toBe('RED_FLAG');
});

test('Not sure asks one follow-up, then is saved as unknown (never No) and a doctor is the answer', async () => {
  await open();
  await press(t('answer.notSure'));
  expect(f).not.toHaveBeenCalled();
  expect(dump()).toContain(ASKED[0].clarification);
  await press(t('answer.notSure'));
  expect(sent()[0].answers).toEqual([{ questionId: ASKED[0].questionId, type: ASKED[0].type, value: null, state: 'unknown', clarificationAttempted: true }]);
  expect(dump()).toContain(t('checkIn.unclear'));
  expect(dump()).not.toContain(t('checkIn.noWarning'));
});

test.each([
  ['CLARIFY', reply('CLARIFY')], ['a question still to be answered', reply('SAFE', { askAgain: ['chest'] })],
])('server %s is not shown as calm', async (_n, body) => {
  server = () => json(body);
  await open();
  await allNo();
  expect(dump()).toContain(t('checkIn.unclear'));
  expect(dump()).not.toContain(t('checkIn.noWarning'));
});

test('calm answers that could not be sent are not calm; sending again keeps the same id', async () => {
  server = () => json({}, 503);
  await open();
  await allNo();
  expect(dump()).toContain(t('checkIn.notSent'));
  expect(dump()).not.toContain(t('checkIn.noWarning'));
  server = () => json(reply('SAFE'));
  await press(t('checkIn.retry'));
  expect(sent().map((b) => b.checkInId)).toEqual(['check-1', 'check-1']);
  expect(dump()).toContain(t('checkIn.noWarning'));
});

test('a region the server has not switched on says so, with 1122 and no retry', async () => {
  server = () => json({ detail: { code: 'REGION_NOT_ENABLED' } }, 409);
  await open('chest'); // every always-asked chest question is yes or no
  for (let i = 0; i < checkInQuestions('chest').length; i++) await press(t('answer.no'));
  expect(dump()).toContain(t('checkIn.areaNotAvailable'));
  expect(dump()).toContain('1122');
});

test('check-in is a conversation: each question and the patient\'s own answer stay above, and a red flag shows only the urgent view', async () => {
  await open();
  await press(t('answer.no'));
  expect(dump()).toContain(ASKED[0].wording);
  expect(dump()).toContain(ASKED[1].wording);
  expect(dump()).toContain(t('checkIn.same'));
  await press(t('answer.yes'));
  expect(dump()).toContain(t('urgent.title'));
  for (const earlier of [ASKED[0].wording, ASKED[1].wording, t('checkIn.same')]) expect(dump()).not.toContain(earlier);
});

test('"worse" with calm answers still sends the patient to a doctor', async () => {
  await act(async () => { tree = create(<CheckIn api={api()} intakeId="a-1" region="shoulder" />); });
  await press(t('checkIn.worse'));
  await allNo();
  expect(dump()).toContain(t('checkIn.worseResult'));
  expect(dump()).not.toContain(t('checkIn.noWarning'));
});

test.each([
  [{ ...reply('SAFE'), score: 1 }], [{ ...reply('SAFE'), checkInId: 'other' }], [{ ...reply('SAFE'), gate: { verdict: 'OK', level: null } }],
  [{ ...reply('SAFE'), askAgain: 'chest' }], [null],
])('a malformed reply is refused %#', (bad) => expect(() => parseCheckIn(bad, 'check-1')).toThrow());

const stop = () => useCheckInStops.getState().stops['a-1'];
const logged = () => mockLog.mock.calls.map((c) => c[1]);
const offline = () => { server = () => { throw new TypeError('Network request failed'); }; };

test('offline, a danger answer stops this assessment at once and is logged on the phone with what fired', async () => {
  offline();
  await open();
  await press(t('answer.yes'));
  expect(stop()?.verdict).toBe('RED_FLAG');
  expect(logged()).toHaveLength(1);
  expect(mockLog.mock.calls[0][0]).toBe('a-1');
  expect(logged()[0]).toMatchObject({ checkInId: 'check-1', from: 'phone', verdict: 'RED_FLAG',
    answers: [{ questionId: ASKED[0].questionId, value: true, state: 'answered' }] });
  expect((logged()[0].firedRules as unknown[]).length).toBeGreaterThan(0);
});

test('offline, a final Not sure stops this assessment too, and is logged as unknown', async () => {
  offline();
  await open();
  await press(t('answer.notSure'));
  expect(stop()).toBeUndefined(); // the one follow-up first
  await press(t('answer.notSure'));
  expect(stop()?.verdict).toBe('CLARIFY');
  expect(logged()[0]).toMatchObject({ from: 'phone', verdict: 'CLARIFY', answers: [{ value: null, state: 'unknown' }] });
});

test.each([
  ['CLARIFY', reply('CLARIFY'), 'CLARIFY'], ['a question still to be answered', reply('SAFE', { askAgain: ['chest'] }), 'CLARIFY'],
  ['RED_FLAG', reply('RED_FLAG'), 'RED_FLAG'],
])('a delivered check-in with server %s stops this assessment', async (_n, body, verdict) => {
  server = () => json(body);
  await open();
  await allNo();
  expect(stop()?.verdict).toBe(verdict);
  expect(logged()[0]).toMatchObject({ from: 'server', verdict });
});

test('a calm check-in stops nothing and logs nothing', async () => {
  await open();
  await allNo();
  expect(stop()).toBeUndefined();
  expect(mockLog).not.toHaveBeenCalled();
});

test('if the result cannot be saved the stop still holds, and the patient is told', async () => {
  mockLog.mockRejectedValue(new Error('disk'));
  offline();
  await open();
  await press(t('answer.yes'));
  expect(stop()?.verdict).toBe('RED_FLAG');
  expect(dump()).toContain(t('checkIn.notSaved'));
});

test.each([['unsent', true], ['sent', false]] as const)('Connect to a doctor names the checked assessment (%s)', async (delivery, isOffline) => {
  const push = jest.spyOn(expoRouter.router, 'push');
  if (isOffline) offline(); else server = () => json(reply('RED_FLAG'));
  await open();
  await press(t('answer.yes'));
  await press(t('scene.connectDoctor'));
  expect(push).toHaveBeenCalledWith({ pathname: '/report/doctor', params: { intake: 'a-1', urgent: '1', checkIn: delivery } });
  push.mockRestore();
});
