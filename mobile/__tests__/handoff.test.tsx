// After the report the bot asks "AI chat or doctor?" in the same thread. Nothing is ever reported as sent without an
// acknowledgement, and the emergency call never waits for anything.
import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import { doctorDirectory } from '../src/handoff/doctors/adapter';
import { Handoff } from '../src/handoff/Handoff';
import { useThread } from '../src/handoff/thread';
import { setLanguage, t } from '../src/i18n';
import { useSession } from '../src/store/session';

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

beforeEach(() => {
  setLanguage('en'); mockOpen.mockReturnValue('intake-1'); useThread.getState().clear();
  useSession.setState({ gateVerdict: 'SAFE', gateOutput: { verdict: 'SAFE', level: 'ROUTINE', score: 0, firedRules: [] } });
});
afterEach(() => act(() => tree.unmount()));

test('the question is asked first, with both choices, and nothing is opened by itself', async () => {
  await render(<Handoff />);
  expect(dump()).toContain(t('handoff.question'));
  expect(pressables(t('handoff.ai'))).toHaveLength(1);
  expect(pressables(t('result.talkDoctor'))).toHaveLength(1);
  expect(has('AssistantChat')).toBe(false);
  expect(has('MyCareThread')).toBe(false);
  expect(dump()).not.toContain(t('doctorList.title'));
});

test('each choice is added to the same thread; the question and the earlier choice stay', async () => {
  await render(<Handoff />);
  await press(t('handoff.ai'));
  expect(has('AssistantChat')).toBe(true);
  await press(t('result.talkDoctor'));
  expect(has('AssistantChat')).toBe(true);
  expect(dump()).toContain(t('doctorList.title'));
  expect(has('MyCareThread')).toBe(false); // a doctor conversation opens only after an acknowledged choice
  expect(dump()).toContain(t('handoff.question'));
});

test('the choices are still there after leaving the screen and coming back, and a new assessment starts without them', async () => {
  await render(<Handoff />);
  await press(t('handoff.ai'));
  act(() => tree.unmount());
  await render(<Handoff />);
  expect(has('AssistantChat')).toBe(true);
  expect(pressables(t('handoff.ai'))).toHaveLength(0);
  await act(async () => {
    useSession.getState().setSelection({ regionId: 'shoulder_left', subRegionId: 'front', point: { x: 0, y: 0, z: 0 }, layer: 'muscle', hitStructure: null });
  });
  expect(has('AssistantChat')).toBe(false);
  expect(pressables(t('handoff.ai'))).toHaveLength(1);
  act(() => useSession.getState().reset());
});

test('the doctor goes first when the questions could not settle it', async () => {
  await render(<Handoff doctorFirst />);
  const wanted = [t('handoff.ai'), t('result.talkDoctor')];
  const order = tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && wanted.includes(n.props.accessibilityLabel)).map((n) => n.props.accessibilityLabel);
  expect(order).toEqual([t('result.talkDoctor'), t('handoff.ai')]);
});

test('SOON offers only the doctor handoff', async () => {
  useSession.setState({ gateVerdict: 'SAFE', gateOutput: { verdict: 'SAFE', level: 'SOON', score: 1, firedRules: [] } });
  await render(<Handoff />);
  expect(pressables(t('result.talkDoctor'))).toHaveLength(1);
  expect(pressables(t('handoff.ai'))).toHaveLength(0);
  expect(pressables(t('choice.book'))).toHaveLength(0);
});

