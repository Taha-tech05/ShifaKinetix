// A stricter server result blocks the screens that need SAFE; it can never open one the phone did not clear.
const mockSession = { activeId: 'intake-1' as string | null, checkpoint: jest.fn(async () => ({ verdict: 'SAFE', firedRules: [] })) };
jest.mock('../src/gate/safetySession', () => ({ openSafetySession: async () => mockSession, safetyFingerprint: () => 'f' }));
jest.mock('expo-router', () => ({ Redirect: (p: { href: string }) => require('react').createElement('Redirect', { href: p.href }) }));

import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import { SafeGuard } from '../src/flow/SafeGuard';
import { clearServerStops, recordServerGate } from '../src/server/serverStop';
import { clearCheckInStops, recordCheckInStop } from '../src/server/checkInStops';
import { useSession } from '../src/store/session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let tree: ReturnType<typeof create>;
const shown = () => JSON.stringify(tree.toJSON());
async function mount() {
  await act(async () => { tree = create(<SafeGuard><Text>advice</Text></SafeGuard>); });
  await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
}
beforeEach(() => { clearServerStops(); clearCheckInStops(); useSession.getState().reset(); useSession.setState({ gateVerdict: 'SAFE' }); mockSession.activeId = 'intake-1'; });
afterEach(() => { act(() => tree.unmount()); });

test('with no server stop the safe screen is shown', async () => {
  await mount();
  expect(shown()).toContain('advice');
});
test.each([['RED_FLAG', '/report/urgent'], ['CLARIFY', '/report/unclear']] as const)('a server %s that arrives while the screen is open replaces it', async (verdict, href) => {
  await mount();
  act(() => recordServerGate('intake-1', { verdict }, true));
  expect(shown()).not.toContain('advice');
  expect(shown()).toContain(href);
});
test('a stop of another assessment does not block this one', async () => {
  recordServerGate('some-other', { verdict: 'RED_FLAG' }, true);
  await mount();
  expect(shown()).toContain('advice');
});
test('a server SAFE never opens a screen the phone did not clear', async () => {
  useSession.setState({ gateVerdict: 'RED_FLAG' });
  recordServerGate('intake-1', { verdict: 'SAFE' }, true);
  await mount();
  expect(shown()).not.toContain('advice');
  expect(shown()).toContain('/report/urgent');
});
test.each([['RED_FLAG', '/report/urgent'], ['CLARIFY', '/report/unclear']] as const)('a check-in %s blocks the safe screens', async (verdict, href) => {
  recordCheckInStop('intake-1', { verdict, level: null });
  await mount();
  expect(shown()).not.toContain('advice');
  expect(shown()).toContain(href);
});
test('a later server SAFE does not clear a check-in stop', async () => {
  recordCheckInStop('intake-1', { verdict: 'RED_FLAG', level: 'EMERGENCY' });
  recordServerGate('intake-1', { verdict: 'SAFE' }, true);
  await mount();
  expect(shown()).not.toContain('advice');
  expect(shown()).toContain('/report/urgent');
});
test('a later unclear check-in does not soften a red flag, from either source', async () => {
  recordCheckInStop('intake-1', { verdict: 'RED_FLAG', level: 'EMERGENCY' });
  recordCheckInStop('intake-1', { verdict: 'CLARIFY', level: null });
  recordServerGate('intake-1', { verdict: 'CLARIFY' }, true);
  await mount();
  expect(shown()).toContain('/report/urgent');
});
