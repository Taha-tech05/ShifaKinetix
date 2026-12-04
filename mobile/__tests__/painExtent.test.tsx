// One point or multiple muscles: asked only when the patient can point, and it only decides whether the trace is offered.
import * as expoRouter from 'expo-router';
import { act, create } from 'react-test-renderer';
import Fork from '../src/app/report/fork';
import { setLanguage, t } from '../src/i18n';
import { useSession } from '../src/store/session';
import { useExtent } from '../src/trace/extent';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let tree: ReturnType<typeof create>;
const pressables = (label: string) => tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label);
const press = async (label: string) => { await act(async () => { pressables(label)[0].props.onPress(); }); };
const nextDisabled = () => pressables(t('common.next'))[0].props.disabled === true;
let push: jest.SpyInstance;

beforeEach(async () => {
  process.env.EXPO_PUBLIC_PAIN_TRACE = '1';
  setLanguage('en');
  useSession.getState().reset();
  useExtent.getState().setExtent(null);
  push = jest.spyOn(expoRouter.router, 'push');
  await act(async () => { tree = create(<Fork />); });
});
afterEach(() => { act(() => tree.unmount()); push.mockRestore(); delete process.env.EXPO_PUBLIC_PAIN_TRACE; });

test('a patient who can point chooses one point or multiple muscles before going on', async () => {
  expect(pressables(t('trace.several'))).toHaveLength(0);
  await press(t('fork.exact'));
  expect(nextDisabled()).toBe(true);
  await press(t('trace.several'));
  expect(nextDisabled()).toBe(false);
  await press(t('common.next'));
  expect(useExtent.getState().extent).toBe('several');
  // the fork answer itself is as it always was
  expect(useSession.getState().answers).toEqual([{ questionId: 'Q_FORK_POINT', type: 'chooseone', value: 'exact', state: 'answered' }]);
  expect(push).toHaveBeenCalledWith('/report/body');
});

test.each(['fork.region', 'fork.unsure'] as const)('with "%s" nothing more is asked and no trace is offered', async (choice) => {
  useExtent.getState().setExtent('several');
  await press(t(choice));
  expect(pressables(t('trace.several'))).toHaveLength(0);
  await press(t('common.next'));
  expect(useExtent.getState().extent).toBeNull();
});

test('a new assessment starts without it', async () => {
  await press(t('fork.exact'));
  await press(t('trace.several'));
  await press(t('common.next'));
  act(() => useSession.getState().reset());
  expect(useExtent.getState().extent).toBeNull();
});

test('with the trace switched off the second question is not asked', async () => {
  process.env.EXPO_PUBLIC_PAIN_TRACE = '0';
  await press(t('fork.exact'));
  expect(pressables(t('trace.several'))).toHaveLength(0);
  expect(nextDisabled()).toBe(false);
});
