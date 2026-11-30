// After the report the bot asks "AI chat or doctor?" in the same thread. Nothing is ever reported as sent without an
// acknowledgement, and the emergency call never waits for anything.
import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import { handoffAdapter } from '../src/handoff/adapter';
import { DoctorPanel } from '../src/handoff/DoctorPanel';
import { Handoff } from '../src/handoff/Handoff';
import type { HandoffAdapter } from '../src/handoff/contract';
import { setLanguage, t } from '../src/i18n';

const mockOpen = jest.fn((): string | null | undefined => 'intake-1');
jest.mock('../src/care/useOpenUploadedIntake', () => ({ useOpenUploadedIntake: () => mockOpen() }));
jest.mock('../src/care/AssistantChat', () => ({ AssistantChat: () => require('react').createElement('AssistantChat') }));
jest.mock('../src/care/MyCareThread', () => ({ MyCareThread: () => require('react').createElement('MyCareThread') }));
jest.mock('../src/server/roleAccess', () => ({ useRoleApi: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let tree: ReturnType<typeof create>;
const dump = () => JSON.stringify(tree.toJSON());
const pressables = (label: string) => tree.root.findAll((n: ReactTestInstance) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label);
const press = async (label: string) => { await act(async () => { pressables(label)[0].props.onPress(); }); };
const render = async (element: React.ReactElement) => { await act(async () => { tree = create(element); }); };
const has = (type: string) => tree.root.findAll((n) => (n.type as unknown) === type).length > 0;

beforeEach(() => { setLanguage('en'); mockOpen.mockReturnValue('intake-1'); });
afterEach(() => act(() => tree.unmount()));

test('the question is asked first, with both choices, and nothing is opened by itself', async () => {
  await render(<Handoff />);
  expect(dump()).toContain(t('handoff.question'));
  expect(pressables(t('handoff.ai'))).toHaveLength(1);
  expect(pressables(t('result.talkDoctor'))).toHaveLength(1);
  expect(has('AssistantChat')).toBe(false);
  expect(has('MyCareThread')).toBe(false);
});

test('each choice is added to the same thread; the question and the earlier choice stay', async () => {
  await render(<Handoff />);
  await press(t('handoff.ai'));
  expect(has('AssistantChat')).toBe(true);
  await press(t('result.talkDoctor'));
  expect(has('AssistantChat')).toBe(true);
  expect(has('MyCareThread')).toBe(true);
  expect(dump()).toContain(t('handoff.question'));
});

test('the doctor goes first when the questions could not settle it', async () => {
  await render(<Handoff doctorFirst />);
  const wanted = [t('handoff.ai'), t('result.talkDoctor')];
  const order = tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && wanted.includes(n.props.accessibilityLabel)).map((n) => n.props.accessibilityLabel);
  expect(order).toEqual([t('result.talkDoctor'), t('handoff.ai')]);
});

test('with the built-in adapter nothing is ever said to be sent, and the patient is told what to do', async () => {
  await render(<DoctorPanel adapter={handoffAdapter} />);
  await press(t('handoff.send'));
  expect(dump()).toContain(t('handoff.notSent'));
  expect(dump()).not.toContain(t('handoff.sent'));
});

test.each([
  ['it fails', { sendAssessment: async () => { throw new Error('network'); } }],
  ['it says not sent', { sendAssessment: async () => ({ status: 'not_sent' as const }) }],
] as [string, HandoffAdapter][])('when %s, it is not reported as sent and can be tried again', async (_n, adapter) => {
  await render(<DoctorPanel adapter={adapter} />);
  await press(t('handoff.send'));
  expect(dump()).toContain(t('handoff.notSent'));
  expect(pressables(t('handoff.send'))).toHaveLength(1);
});

test('only an acknowledgement is shown as sent', async () => {
  await render(<DoctorPanel adapter={{ sendAssessment: async () => ({ status: 'acknowledged' }) }} />);
  await press(t('handoff.send'));
  expect(dump()).toContain(t('handoff.sent'));
});

test('with no confirmed assessment the adapter is not called', async () => {
  mockOpen.mockReturnValue(null);
  const sendAssessment = jest.fn(async () => ({ status: 'acknowledged' as const }));
  await render(<DoctorPanel adapter={{ sendAssessment }} />);
  await press(t('handoff.send'));
  expect(sendAssessment).not.toHaveBeenCalled();
  expect(dump()).toContain(t('handoff.notSent'));
});

test('the emergency call is there while the phone is still looking and while a send hangs', async () => {
  mockOpen.mockReturnValue(undefined);
  await render(<DoctorPanel adapter={{ sendAssessment: () => new Promise(() => undefined) }} />);
  expect(dump()).toContain('1122');
  act(() => tree.unmount());
  mockOpen.mockReturnValue('intake-1');
  await render(<DoctorPanel adapter={{ sendAssessment: () => new Promise(() => undefined) }} />);
  await press(t('handoff.send'));
  expect(dump()).toContain('1122');
});
