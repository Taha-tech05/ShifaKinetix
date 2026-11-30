// TA-13: Change on an earlier safety answer, in the real shared sheet. It only opens the safety screen's own review of that
// question; nothing is saved by the button itself. Fictional data only.
import * as expoRouter from 'expo-router';
import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import { forceChatUiForTests } from '../src/chat/config';
import { bankFor } from '../src/gate/evaluate';
import { setLanguage } from '../src/i18n';
import { useSession } from '../src/store/session';
import { SceneHostContext, useScene } from '../src/ui/scene';
import { SceneHost } from '../src/ui/SceneHost';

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

const question = bankFor('knee')!.questions.find((q) => q.type === 'yesno')!;
let tree: ReturnType<typeof create>;
let push: jest.SpyInstance;
let replace: jest.SpyInstance;
const changes = () => tree.root.findAll((n: ReactTestInstance) => (n.type as unknown) === 'Pressable'
  && String(n.props.accessibilityLabel).startsWith('Change: '));

function mount(leaf: string, mode: 'questions' | 'redflag' | 'caution' = 'questions') {
  act(() => useScene.setState({ mode, sheet: null }));
  act(() => { tree = create(<SceneHostContext.Provider value><SceneHost leaf={leaf} /></SceneHostContext.Provider>); });
  const root = tree.root.findAll((n) => typeof n.props?.onLayout === 'function' && n.props?.pointerEvents === 'box-none')[0];
  act(() => root.props.onLayout({ nativeEvent: { layout: { width: 400, height: 800, x: 0, y: 0 } } }));
  act(() => { jest.runOnlyPendingTimers(); });
}

beforeEach(() => {
  jest.useFakeTimers();
  setLanguage('en');
  push = jest.spyOn(expoRouter.router, 'push');
  replace = jest.spyOn(expoRouter.router, 'replace');
  useSession.getState().reset();
  useSession.setState({
    selection: { regionId: 'knee_left', subRegionId: 'knee_front', point: { x: 0, y: 0, z: 0 }, layer: 'muscle', hitStructure: null },
    answers: [{ questionId: question.questionId, type: 'yesno', state: 'answered', value: false },
      { questionId: 'Q_BASICS_WHEN', type: 'chooseone', state: 'answered', value: 'today' }],
  });
});
afterEach(() => {
  act(() => tree.unmount());
  act(() => { jest.runOnlyPendingTimers(); });
  push.mockRestore();
  replace.mockRestore();
  jest.useRealTimers();
  forceChatUiForTests(null);
});

test.each([[true, 'danger'], [true, 'reask'], [false, 'danger']])('new chat %s, %s: an earlier safety answer can be changed', (chatUi, leaf) => {
  forceChatUiForTests(chatUi);
  mount(leaf);
  const found = changes();
  expect(found.map((b) => b.props.accessibilityLabel)).toEqual([`Change: ${question.wording}`]); // not the basics answer
  const before = useSession.getState().answers;
  act(() => found[0].props.onPress());
  // the safety screen is replaced: nothing out of date stays underneath it
  expect(replace).toHaveBeenCalledWith({ pathname: '/report/danger', params: { review: question.questionId } });
  expect(push).not.toHaveBeenCalled();
  expect(useSession.getState().answers).toBe(before); // the button itself saves nothing
});

test.each(['basics', 'safe', 'movement', 'result', 'urgent', 'unclear'])('the %s screen offers no Change on safety answers', (leaf) => {
  mount(leaf);
  expect(changes()).toHaveLength(0);
});

test.each(['redflag', 'caution'] as const)('in the %s state nothing can be changed from the history', (mode) => {
  mount('danger', mode);
  expect(changes()).toHaveLength(0);
});
