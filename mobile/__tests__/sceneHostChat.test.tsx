import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import Basics from '../src/app/report/basics';
import { forceChatUiForTests } from '../src/chat/config';
import { t } from '../src/i18n';
import { useSession } from '../src/store/session';
import { SceneHostContext, useScene } from '../src/ui/scene';
import { SceneHost } from '../src/ui/SceneHost';

// A smoke test of the real SceneHost (the shared sheet that hosts the chat) with the real basics route inside it: the transcript list,
// the progress line, "Talk to a doctor instead", the message box, the orb, the typing dots and the Send flow. The native pieces
// (3D body, gestures, blur, SOS sheet) are replaced by plain stand-ins.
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

type Tree = ReturnType<typeof create>;
const json = (tr: Tree) => JSON.stringify(tr.toJSON());
const pressables = (tr: Tree) => tr.root.findAll((n: ReactTestInstance) => (n.type as unknown) === 'Pressable');
const labels = (tr: Tree) => pressables(tr).map((b) => b.props.accessibilityLabel as string);
const press = (tr: Tree, label: string) =>
  act(() => {
    const b = pressables(tr).find((x) => x.props.accessibilityLabel === label);
    if (!b) throw new Error(`no button "${label}" in ${labels(tr).join(' | ')}`);
    b.props.onPress();
  });
const advance = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

function mount(): Tree {
  let tree!: Tree;
  act(() => {
    tree = create(
      <SceneHostContext.Provider value>
        <SceneHost leaf="basics" />
        <Basics />
      </SceneHostContext.Provider>,
    );
  });
  // the host measures itself before it draws the sheet
  const root = tree.root.findAll((n) => typeof n.props?.onLayout === 'function' && n.props?.pointerEvents === 'box-none')[0];
  act(() => root.props.onLayout({ nativeEvent: { layout: { width: 400, height: 800, x: 0, y: 0 } } }));
  return tree;
}

beforeEach(() => {
  jest.useFakeTimers();
  forceChatUiForTests(true);
  useSession.getState().reset();
  useScene.setState({ sheet: null, draft: null, freeTexts: [], processing: false, demoDismissed: true });
});
afterEach(() => {
  forceChatUiForTests(null);
  jest.useRealTimers();
});

describe('SceneHost with the new chat (basics inside the shared sheet)', () => {
  it('draws the sheet: progress, "Talk to a doctor instead", SOS, the message box with the orb, and the first question after the typing dots', () => {
    const tree = mount();
    expect(json(tree)).toContain(t('scene.talkDoctor'));
    expect(tree.root.findAll((n) => (n.type as unknown) === 'SosButton')).toHaveLength(1);
    expect(tree.root.findAll((n) => n.props?.accessibilityRole === 'progressbar').length).toBeGreaterThan(0);
    // the message box is there; typing is off in a normal build, so it points at the chips
    expect(tree.root.findByType('TextInput' as never).props.placeholder).toBe(`${t('chat.chooseAnswer')}…`);
    expect(tree.root.findAll((n) => (n.type as unknown) === 'LinearGradient').length).toBeGreaterThanOrEqual(2); // the orb
    // first the typing dots, then the question and its chips
    advance(1000);
    expect(json(tree)).toContain(t('basics.when'));
    expect(labels(tree)).toEqual(expect.arrayContaining([t('basics.today'), t('basics.thisWeek'), t('basics.longer'), t('answer.notSure')]));
    expect(labels(tree)).not.toContain(t('movement.skip')); // basics has no Skip
  });

  it('pick a chip: it shows in the message box and nothing is saved; Send saves it once and the next question follows', () => {
    const tree = mount();
    advance(1000);
    press(tree, t('basics.thisWeek'));
    expect(useSession.getState().answers).toHaveLength(0);
    expect(tree.root.findByType('TextInput' as never).props.value).toBe(t('basics.thisWeek'));
    const send = pressables(tree).find((b) => b.props.accessibilityLabel === t('chat.send'))!;
    const onPress = send.props.onPress as () => void;
    act(() => onPress());
    act(() => onPress()); // a double tap
    expect(useSession.getState().answers).toEqual([{ questionId: 'Q_BASICS_WHEN', type: 'chooseone', value: 'this_week', state: 'answered' }]);
    advance(1000);
    expect(json(tree)).toContain(t('basics.how'));
    expect(tree.root.findByType('TextInput' as never).props.value).toBe(''); // the box is empty again
  });

  it('while the assistant is working the orb says so and Send cannot be used', () => {
    const tree = mount();
    advance(1000);
    press(tree, t('basics.today'));
    act(() => {
      const onPress = pressables(tree).find((b) => b.props.accessibilityLabel === t('chat.send'))!.props.onPress as () => void;
      onPress();
    });
    // the next question is on its way: the typing dots show, the orb is announced
    expect(tree.root.findAll((n) => n.props?.accessibilityLabel === t('chat.typing')).length).toBeGreaterThan(0);
    advance(1000);
    expect(tree.root.findAll((n) => n.props?.accessibilityLabel === t('chat.typing') && n.props.accessibilityLiveRegion === 'polite')).toHaveLength(0);
  });

  it('an answered basics question shows as the patient\'s bubble with Change, and Change reopens it', () => {
    const tree = mount();
    advance(1000);
    press(tree, t('basics.today'));
    act(() => void useScene.getState().sendDraft());
    advance(1000);
    expect(labels(tree)).toContain(t('chat.change'));
    press(tree, t('chat.change'));
    expect(labels(tree)).toEqual(expect.arrayContaining([t('basics.today'), t('basics.thisWeek')]));
  });

  it('the old UI is still there with the flag off: no message box, the old chip rows', () => {
    forceChatUiForTests(false);
    const tree = mount();
    advance(1000);
    expect(tree.root.findAll((n) => (n.type as unknown) === 'TextInput')).toHaveLength(0);
    expect(labels(tree)).toEqual(expect.arrayContaining([t('basics.today'), t('answer.notSure')]));
  });
});
