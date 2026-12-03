// The shared 3D screen: a 3D stage left over from a movement or the result must not loop on another route (it crashed the app with
// "Too many re-renders"), and the final report grows over the body after a short pause. Native pieces are stand-ins.
import { act, create } from 'react-test-renderer';
import { useSession } from '../src/store/session';
import { SceneHostContext, useScene } from '../src/ui/scene';
import { COVER_HOLD_MS, SceneHost } from '../src/ui/SceneHost';

jest.mock('react-native', () => ({
  ...jest.requireActual('./support/react-native'),
  Keyboard: { addListener: () => ({ remove: () => undefined }) },
}));
jest.mock('expo-blur', () => ({ BlurView: () => null, BlurTargetView: (p: { children?: unknown }) => require('react').createElement('BlurTargetView', {}, p.children) }));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('react-native-gesture-handler', () => {
  const chain: Record<string, unknown> = {};
  const builder: unknown = new Proxy(chain, { get: (_t, k) => (k === 'then' ? undefined : () => builder) });
  return { Gesture: { Pan: () => builder, Tap: () => builder, Exclusive: () => builder }, GestureDetector: (p: { children?: unknown }) => p.children };
});
jest.mock('../src/components/BodyViewer', () => ({ BodyViewer: () => null }));
jest.mock('../src/components/movement/MovementStage', () => ({ MovementStage: () => null }));
jest.mock('../src/components/movement/LegStage', () => ({ LegStage: () => null }));
jest.mock('../src/components/SosButton', () => ({ SosButton: () => require('react').createElement('SosButton') }));
jest.mock('../src/ui/LanguageMenu', () => ({ LanguageMenu: () => null }));
jest.mock('../src/ui/Legend', () => ({ Legend: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const stage = { side: 'right' as const, paused: true, autoFocus: false, highlightIds: [] as string[] };
let tree: ReturnType<typeof create>;
const host = (leaf: string) => <SceneHostContext.Provider value><SceneHost leaf={leaf} /></SceneHostContext.Provider>;
function mount(leaf: string) {
  act(() => { tree = create(host(leaf)); });
  const root = tree.root.findAll((n) => typeof n.props?.onLayout === 'function' && n.props?.pointerEvents === 'box-none')[0];
  act(() => root.props.onLayout({ nativeEvent: { layout: { width: 400, height: 800, x: 0, y: 0 } } }));
}
const covered = () => tree.root.findAll((n) => n.props?.testID === 'body-cover').length > 0;
const advance = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  useSession.getState().reset();
  useScene.setState({ sheet: null, stage: null, stepKey: '', draft: null, freeTexts: [], processing: false, demoDismissed: true });
});
afterEach(() => { act(() => tree.unmount()); jest.useRealTimers(); });

describe('a 3D stage that is still set on a route without one', () => {
  it.each(['followup', 'doctor', 'describe', 'safe'])('does not loop on "%s"', (leaf) => {
    useScene.setState({ stage });
    expect(() => mount(leaf)).not.toThrow();
  });

  it('does not loop when the route changes away from the result', () => {
    useScene.setState({ stage, stepKey: 'result' });
    mount('result');
    expect(() => act(() => tree.update(host('doctor')))).not.toThrow();
  });
});

describe('the final report', () => {
  it('shows the body first, then grows over it', () => {
    useScene.setState({ stepKey: 'result' });
    mount('result');
    expect(covered()).toBe(false);
    advance(COVER_HOLD_MS - 50);
    expect(covered()).toBe(false);
    advance(100);
    expect(covered()).toBe(true);
  });

  it('no other step is covered, and leaving the report uncovers the body', () => {
    useScene.setState({ stepKey: 'movement' });
    mount('movement');
    advance(COVER_HOLD_MS * 3);
    expect(covered()).toBe(false);
    act(() => { useScene.setState({ stepKey: 'result' }); tree.update(host('result')); });
    advance(COVER_HOLD_MS + 100);
    expect(covered()).toBe(true);
    act(() => { useScene.setState({ stepKey: 'confirm' }); tree.update(host('confirm')); });
    expect(covered()).toBe(false);
  });
});

describe('scrolling the report does not stop it growing', () => {
  it('grows even when the report is scrolled before the pause ends', () => {
    useScene.setState({ stepKey: 'result' });
    mount('result');
    const list = tree.root.findAll((n) => typeof n.props?.onScrollBeginDrag === 'function')[0];
    if (list) act(() => list.props.onScrollBeginDrag());
    advance(COVER_HOLD_MS + 100);
    expect(covered()).toBe(true);
  });
});
