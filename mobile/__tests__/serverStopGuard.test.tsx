// A stricter server result blocks the screens that need SAFE; it can never open one the phone did not clear.
const mockSession = { activeId: 'intake-1' as string | null, checkpoint: jest.fn(async () => ({ verdict: 'SAFE', firedRules: [] })) };
jest.mock('../src/gate/safetySession', () => ({ openSafetySession: async () => mockSession, safetyFingerprint: () => 'f' }));
jest.mock('expo-router', () => ({ Redirect: (p: { href: string }) => require('react').createElement('Redirect', { href: p.href }) }));

import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import { SafeGuard } from '../src/flow/SafeGuard';
import { clearServerStops, recordServerGate } from '../src/server/serverStop';
import { useSession } from '../src/store/session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let tree: ReturnType<typeof create>;
const shown = () => JSON.stringify(tree.toJSON());
async function mount() {
  await act(async () => { tree = create(<SafeGuard><Text>advice</Text></SafeGuard>); });
  await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
}
beforeEach(() => { clearServerStops(); useSession.getState().reset(); useSession.setState({ gateVerdict: 'SAFE' }); mockSession.activeId = 'intake-1'; });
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
