// One point or multiple muscles: asked on the body screen once a spot is chosen, only when the patient can point (exact mode), and
// it only decides whether the trace is offered (Taha's flow, 2026-12-05). The fork answer is unchanged.
jest.mock('../src/gate/safetySession', () => ({ openSafetySession: async () => ({ activeId: null }) }));
import * as expoRouter from 'expo-router';
import { act, create } from 'react-test-renderer';
import Body from '../src/app/report/body';
import Fork from '../src/app/report/fork';
import { setLanguage, t } from '../src/i18n';
import { useSession } from '../src/store/session';
import { useExtent } from '../src/trace/extent';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let tree: ReturnType<typeof create>;
const pressables = (label: string) => tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label);
const press = async (label: string) => { await act(async () => { pressables(label)[0].props.onPress(); }); };
const nextDisabled = () => pressables(t('common.next'))[0].props.disabled === true;
const SPOT = { regionId: 'shoulder_right', subRegionId: 'front', point: { x: 0, y: 0, z: 0 }, layer: 'muscle', hitStructure: null } as never;
let push: jest.SpyInstance;

async function body(mode: 'exact' | 'region') {
  useSession.setState({ mode, selection: SPOT });
  await act(async () => { tree = create(<Body />); });
}

beforeEach(() => {
  process.env.EXPO_PUBLIC_PAIN_TRACE = '1';
  setLanguage('en');
  useSession.getState().reset();
  useExtent.getState().setExtent(null);
  push = jest.spyOn(expoRouter.router, 'push');
});
afterEach(() => { act(() => tree.unmount()); push.mockRestore(); delete process.env.EXPO_PUBLIC_PAIN_TRACE; });

test('the fork asks only how the patient can point, and its answer is as it always was', async () => {
  await act(async () => { tree = create(<Fork />); });
  await press(t('fork.exact'));
  expect(pressables(t('trace.several'))).toHaveLength(0);
  await press(t('common.next'));
  expect(useSession.getState().answers).toEqual([{ questionId: 'Q_FORK_POINT', type: 'chooseone', value: 'exact', state: 'answered' }]);
  expect(push).toHaveBeenCalledWith('/report/body');
});

test('a patient who can point chooses one point or multiple muscles on the body screen before going on', async () => {
  await body('exact');
  expect(nextDisabled()).toBe(true);
  await press(t('trace.several'));
  expect(nextDisabled()).toBe(false);
  await press(t('common.next'));
  expect(useExtent.getState().extent).toBe('several');
  expect(push).toHaveBeenCalledWith('/report/confirm');
});

test('in region mode nothing more is asked and no trace is offered', async () => {
  useExtent.getState().setExtent('several');
  await body('region');
  expect(pressables(t('trace.several'))).toHaveLength(0);
  await press(t('common.next'));
  expect(useExtent.getState().extent).toBeNull();
});

test('a new assessment starts without it', async () => {
  await body('exact');
  await press(t('trace.several'));
  await press(t('common.next'));
  act(() => useSession.getState().reset());
  expect(useExtent.getState().extent).toBeNull();
});

test('with the trace switched off the second question is not asked', async () => {
  process.env.EXPO_PUBLIC_PAIN_TRACE = '0';
  await body('exact');
  expect(pressables(t('trace.several'))).toHaveLength(0);
  expect(nextDisabled()).toBe(false);
});
