// The description route (T18). Taha's flow (2026-12-05): it follows pinpointing and comes BEFORE the red-flag questions; it is
// optional, never answers a safety question, and nothing is uploaded from it (the upload is on the result, after SAFE).
// Re-entered after SAFE it still runs the gate again before moving on.
const mockSession = { activeId: 'intake-1', checkpoint: jest.fn(async () => ({ verdict: 'SAFE', firedRules: [] })) };
jest.mock('../src/gate/safetySession', () => ({ openSafetySession: async () => mockSession, safetyFingerprint: () => 'f' }));
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  Redirect: (p: { href: string }) => require('react').createElement('Redirect', { href: p.href }),
  router: { replace: (to: string) => mockReplace(to), back: jest.fn() }, useFocusEffect: () => undefined,
}));
jest.mock('../src/storage/nativeStore', () => ({ openIntakeStore: async () => ({ logTypedHold: async () => undefined }) }));

import { act, create } from 'react-test-renderer';
import Describe from '../src/app/report/describe';
import { clearHolds } from '../src/description/holds';
import { useDescription } from '../src/description/state';
import { setLanguage, t } from '../src/i18n';
import { useSession } from '../src/store/session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let tree: ReturnType<typeof create>;
const wait = () => new Promise((r) => setTimeout(r, 10));
const dump = () => JSON.stringify(tree.toJSON());
const mount = async () => { await act(async () => { tree = create(<Describe />); }); await act(async () => { await wait(); }); };
const press = async (label: string) => {
  const button = tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label)[0];
  await act(async () => { button.props.onPress(); await wait(); });
};

beforeEach(() => {
  setLanguage('en'); clearHolds(); mockReplace.mockClear(); mockSession.checkpoint.mockClear();
  mockSession.checkpoint.mockImplementation(async () => ({ verdict: 'SAFE', firedRules: [] }));
  useDescription.getState().reset(); useSession.getState().reset();
  useSession.setState({ gateVerdict: 'SAFE', mode: 'exact',
    selection: { regionId: 'shoulder_right', subRegionId: 'front', point: { x: 0, y: 0, z: 0 }, layer: 'muscle', hitStructure: null } as never });
});
afterEach(() => { act(() => tree.unmount()); delete process.env.EXPO_PUBLIC_DESCRIPTION; });

test('shown after SAFE with the consent text; declining runs the gate again and moves on', async () => {
  await mount();
  expect(dump()).not.toContain(t('describe.draft')); // banner removed (Taha, 2026-12-08); the consent text stays
  expect(dump()).toContain(t('describe.consentStays'));
  mockSession.checkpoint.mockClear();
  await press(t('describe.decline'));
  expect(mockSession.checkpoint).toHaveBeenCalled();
  expect(mockReplace).toHaveBeenLastCalledWith('/report/followup');
});

test('a gate that is no longer SAFE at Continue wins', async () => {
  await mount();
  mockSession.checkpoint.mockImplementation(async () => ({ verdict: 'RED_FLAG', firedRules: [] }));
  await press(t('describe.decline'));
  expect(mockReplace).toHaveBeenLastCalledWith('/report/urgent');
});

test('before the safety questions the step is shown and leads on to them; nothing decides SAFE here', async () => {
  useSession.setState({ gateVerdict: null });
  await mount();
  expect(dump()).toContain(t('describe.consentStays'));
  await press(t('describe.decline'));
  expect(mockSession.checkpoint).not.toHaveBeenCalled();
  expect(mockReplace).toHaveBeenLastCalledWith('/report/basics');
});

test('switched off before the safety questions: straight to them', async () => {
  process.env.EXPO_PUBLIC_DESCRIPTION = '0';
  useSession.setState({ gateVerdict: null });
  await mount();
  expect(dump()).toContain('/report/basics');
});

test('switched off: straight to the usual next step', async () => {
  process.env.EXPO_PUBLIC_DESCRIPTION = '0';
  await mount();
  expect(dump()).toContain('/report/followup');
  expect(dump()).not.toContain(t('describe.consentStays'));
});
