import * as fs from 'fs';
import * as path from 'path';
import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import Basics from '../src/app/report/basics';
import { forceChatUiForTests } from '../src/chat/config';
import { BOTTOM_ANCHOR, composerAllowed, composerBottomOffset, isCompact, isImmediate, selectRows } from '../src/chat/live/helpers';
import { LiveComposer } from '../src/chat/live/LiveComposer';
import { NOT_SURE_ID, QuestionBlock } from '../src/chat/live/QuestionBlock';
import { dangerLive, narrowingLive } from '../src/chat/liveAdapters';
import type { ChatQuestion } from '../src/chat/types';
import { dangerQuestions } from '../src/flow/dangerQuestions';
import { t } from '../src/i18n';
import { discriminatorQuestions } from '../src/narrowing/bank';
import { useSession } from '../src/store/session';
import { SceneHostContext, useScene } from '../src/ui/scene';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Tree = ReturnType<typeof create>;
const render = (el: React.ReactElement): Tree => {
  let tree!: Tree;
  act(() => {
    tree = create(el);
  });
  return tree;
};
const pressables = (root: ReactTestInstance) => root.findAll((n) => (n.type as unknown) === 'Pressable');
const labels = (root: ReactTestInstance) => pressables(root).map((b) => b.props.accessibilityLabel as string);
const button = (tree: Tree, label: string) => {
  const b = pressables(tree.root).find((x) => x.props.accessibilityLabel === label);
  if (!b) throw new Error(`no button "${label}" in ${labels(tree.root).join(' | ')}`);
  return b;
};
const press = (tree: Tree, label: string) => act(() => button(tree, label).props.onPress());
const json = (t0: Tree) => JSON.stringify(t0.toJSON());
const YN = { yes: 'Yes', no: 'No' };

beforeEach(() => {
  jest.useFakeTimers();
  useSession.getState().reset();
  useScene.setState({ sheet: null, freeTexts: [] });
});
afterEach(() => {
  forceChatUiForTests(null);
  jest.useRealTimers();
});

describe('QuestionBlock', () => {
  const q = discriminatorQuestions('en')[0];

  it('options inline under the question; Not sure and Skip in a separate, quieter row', () => {
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={() => undefined} />);
    const secondary = tree.root.findAll((n) => n.props.testID === 'secondary-chips')[0];
    expect(labels(secondary)).toEqual(['Not sure', 'Skip']);
    const main = labels(tree.root).filter((l) => !labels(secondary).includes(l));
    expect(main).toEqual(['Yes', 'No']);
    expect(json(tree)).toContain(q.text);
  });

  it('records the answer synchronously on the tap, before any animation', () => {
    const calls: [string | null, string][] = [];
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={(id, source) => calls.push([id, source])} reduceMotion={false} />);
    press(tree, 'Yes');
    expect(calls).toEqual([['yes', 'chip']]); // no timer has run yet
    expect(labels(tree.root)).toContain('No'); // the other chips are still there, fading
    act(() => {
      jest.advanceTimersByTime(400);
    });
    expect(labels(tree.root)).not.toContain('No'); // then the answer shows as the patient's bubble
    expect(json(tree)).toContain('Yes');
  });

  it('a double tap, or a tap on another chip right after, answers once', () => {
    const calls: unknown[] = [];
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={(id, source) => calls.push([id, source])} reduceMotion={false} />);
    const yes = button(tree, 'Yes');
    const no = button(tree, 'No');
    act(() => yes.props.onPress());
    act(() => yes.props.onPress());
    act(() => no.props.onPress());
    expect(calls).toEqual([['yes', 'chip']]);
  });

  it('Not sure and Skip both report null (unknown), never an option', () => {
    const a: unknown[] = [];
    press(render(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={(id, s) => a.push([id, s])} reduceMotion />), 'Not sure');
    const b: unknown[] = [];
    press(render(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={(id, s) => b.push([id, s])} reduceMotion />), 'Skip');
    expect(a).toEqual([[null, 'not_sure']]);
    expect(b).toEqual([[null, 'skip']]);
  });

  it('red-flag questions never show Skip, even if the object says allow_skip', () => {
    for (const rq of dangerQuestions().filter((x) => x.type === 'yesno' || x.type === 'chooseone')) {
      const lq = dangerLive(rq);
      const tampered = { ...lq, chat: { ...lq.chat, allow_skip: true } as ChatQuestion };
      const tree = render(<QuestionBlock lq={tampered} onChoose={() => undefined} />);
      expect(labels(tree.root)).not.toContain('Skip');
      expect(labels(tree.root)).toContain('Not sure');
    }
  });

  it('a saved answer shows as selected when the question is shown again (back navigation)', () => {
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} selectedId="no" onChoose={() => undefined} />);
    expect(button(tree, 'No').props.accessibilityState.selected).toBe(true);
    expect(button(tree, 'Yes').props.accessibilityState.selected).toBe(false);
    const sure = render(<QuestionBlock lq={narrowingLive(q, YN)} selectedId={NOT_SURE_ID} onChoose={() => undefined} />);
    expect(button(sure, 'Not sure').props.accessibilityState.selected).toBe(true);
  });

  it('changeable: an answered question is the patient\'s bubble with Change; Change re-opens it and the new tap is saved by the same handler', () => {
    const calls: unknown[] = [];
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} selectedId="yes" changeable onChoose={(id, s) => calls.push([id, s])} reduceMotion />);
    expect(labels(tree.root)).toEqual(['Change']);
    expect(json(tree)).toContain('Yes');
    press(tree, 'Change');
    expect(labels(tree.root)).toContain('No');
    press(tree, 'No');
    expect(calls).toEqual([['no', 'chip']]);
  });

  it('not changeable: no Change control', () => {
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={() => undefined} reduceMotion />);
    press(tree, 'Yes');
    expect(labels(tree.root)).not.toContain('Change');
  });

  it('disabled chips emit nothing', () => {
    const calls: unknown[] = [];
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} disabled onChoose={() => calls.push(1)} reduceMotion />);
    press(tree, 'Yes');
    expect(calls).toHaveLength(0);
  });

  it('long Urdu text and big fonts: chips and bubbles wrap (no line cap below 6, no fixed heights)', () => {
    const urdu = 'یہ ایک بہت لمبا عبوری سوال ہے جو بڑے فونٹ اور دائیں سے بائیں لکھائی میں درست طرح لپٹنا چاہیے، کٹنا نہیں چاہیے۔';
    const lq = narrowingLive({ ...q, text: urdu }, { yes: 'جی ہاں، یہ بالکل ایسا ہی ہے اور مجھے درد ہوتا ہے', no: 'جی نہیں' });
    const tree = render(<QuestionBlock lq={lq} onChoose={() => undefined} />);
    expect(json(tree)).toContain(urdu);
    for (const node of tree.root.findAll((n) => (n.type as unknown) === 'Text')) {
      if (node.props.numberOfLines !== undefined) expect(node.props.numberOfLines).toBeGreaterThanOrEqual(6);
    }
    for (const f of ['QuestionBlock.tsx', 'LiveComposer.tsx', 'SeeBodyPill.tsx', 'EarlierHandle.tsx']) {
      const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'chat', 'live', f), 'utf8');
      expect(src).not.toMatch(/(^|[^a-zA-Z])height: \d/m); // only minHeight / maxHeight / width x height squares for buttons
    }
  });

  it('the list is bottom-anchored (no big empty gap above the options)', () => {
    expect(BOTTOM_ANCHOR).toEqual({ flexGrow: 1, justifyContent: 'flex-end' });
    expect(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'SceneHost.tsx'), 'utf8')).toContain('bottomAnchor: BOTTOM_ANCHOR');
  });
});

describe('basics: the new chat saves exactly what the old rows saved', () => {
  const run = (chat: boolean, taps: string[]) => {
    useSession.getState().reset();
    forceChatUiForTests(chat);
    const tree = render(<Basics />);
    for (const label of taps) {
      act(() => button(tree, label).props.onPress());
      act(() => {
        jest.advanceTimersByTime(400);
      });
    }
    return useSession.getState().answers;
  };

  it('all four questions answered with chips', () => {
    const taps = [t('basics.today'), t('basics.slowly'), '7', t('basics.constant')];
    const old = run(false, taps);
    const fresh = run(true, taps);
    expect(old).toHaveLength(4);
    expect(fresh).toEqual(old);
  });

  it('Not sure is saved as unknown with a null value, like before', () => {
    const old = run(false, [t('answer.notSure')]);
    const fresh = run(true, [t('answer.notSure')]);
    expect(old[0]).toMatchObject({ state: 'unknown', value: null });
    expect(fresh).toEqual(old);
  });

  it('changing an answer (Change, then another option) ends with the same saved answers', () => {
    const old = run(false, [t('basics.today'), t('basics.thisWeek')]);
    const useChange = (() => {
      useSession.getState().reset();
      forceChatUiForTests(true);
      const tree = render(<Basics />);
      press(tree, t('basics.today'));
      act(() => {
        jest.advanceTimersByTime(400);
      });
      press(tree, t('chat.change'));
      press(tree, t('basics.thisWeek'));
      return useSession.getState().answers.filter((a) => a.questionId === 'Q_BASICS_WHEN');
    })();
    expect(useChange).toEqual(old.filter((a) => a.questionId === 'Q_BASICS_WHEN'));
    expect(useChange[0]).toMatchObject({ state: 'answered', value: 'this_week' });
  });

  it('the draft label of the live app stays', () => {
    forceChatUiForTests(true);
    const tree = render(<Basics />);
    expect(json(tree)).toContain(t('followUp.placeholderTag'));
  });

  it('the old UI is untouched with the flag off: its chips are still the old rows', () => {
    forceChatUiForTests(false);
    const tree = render(<Basics />);
    // (outside the shared sheet the route also draws its own Back chip)
    expect(labels(tree.root).filter((l) => l !== t('live.back'))).toEqual([t('basics.today'), t('basics.thisWeek'), t('basics.longer'), t('answer.notSure')]);
  });
});

describe('dev composer', () => {
  const q = discriminatorQuestions('en')[0];
  const free = (type: ChatQuestion['type'], allow: boolean): ChatQuestion => ({ ...narrowingLive(q, YN).chat, type, allow_free_text: allow });

  it('flags decide where it is shown: off live, on in dev, never on red-flag without its own flag', () => {
    const live = { composer: false, redFlag: false };
    const dev = { composer: true, redFlag: false };
    const devRed = { composer: true, redFlag: true };
    expect(composerAllowed(free('basics', true), live)).toBe(false);
    expect(composerAllowed(free('basics', true), dev)).toBe(true);
    expect(composerAllowed(free('narrowing', false), dev)).toBe(false);
    expect(composerAllowed(free('red_flag', true), dev)).toBe(false);
    expect(composerAllowed(free('red_flag', true), devRed)).toBe(true);
    expect(composerAllowed(null, dev)).toBe(false);
  });

  it('LiveComposer: Send only with text, no attach icon, sends once, then clears', () => {
    const sent: string[] = [];
    const tree = render(<LiveComposer onSubmit={(x) => sent.push(x)} reduceMotion />);
    expect(labels(tree.root)).toEqual([]); // nothing to send yet, and no attach button
    expect(JSON.stringify(tree.toJSON())).not.toContain('attach');
    const input = () => tree.root.findByType('TextInput' as never);
    expect(input().props.placeholder).toBe(`${t('chat.writeIn')}…`);
    act(() => input().props.onChangeText('   '));
    expect(labels(tree.root)).toEqual([]);
    act(() => input().props.onChangeText('it hurts at night'));
    expect(labels(tree.root)).toEqual([t('chat.send')]);
    const onPress = button(tree, t('chat.send')).props.onPress as () => void; // the button disappears after the first send; a stale second tap still must not send
    act(() => onPress());
    act(() => onPress());
    expect(sent).toEqual(['it hurts at night']);
    expect(input().props.value).toBe('');
  });

  it('compact: the composer shrinks to one line', () => {
    const tree = render(<LiveComposer compact onSubmit={() => undefined} reduceMotion />);
    expect(tree.root.findByType('TextInput' as never).props.multiline).toBe(false);
  });

  it('a submitted text records unknown (never false) and shows the user bubble with the demo line', () => {
    forceChatUiForTests(true);
    render(
      <SceneHostContext.Provider value>
        <Basics />
      </SceneHostContext.Provider>,
    );
    const chat = useScene.getState().sheet?.chat;
    expect(chat?.question.id).toBe('Q_BASICS_WHEN');
    act(() => chat?.onFreeText?.('my shoulder feels strange'));
    const saved = useSession.getState().answers.filter((a) => a.questionId === 'Q_BASICS_WHEN');
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ state: 'unknown', value: null });
    expect(saved[0].value).not.toBe(false);
    expect(useScene.getState().freeTexts.map((f) => f.text)).toEqual(['my shoulder feels strange']);
    expect(t('chat.demoFreeText')).toBe("Demo: free text isn't matched yet, recorded as Not sure");
  });
});

describe('sheet state helpers', () => {
  it('compact: body visible and the sheet at or below its fit height (half the screen); never when expanded or hidden', () => {
    expect(isCompact(true, 'compressed', 320, 800)).toBe(true);
    expect(isCompact(true, 'free', 410, 800)).toBe(false);
    expect(isCompact(true, 'expanded', 300, 800)).toBe(false);
    expect(isCompact(false, 'compressed', 300, 800)).toBe(false);
    expect(isCompact(true, 'compressed', 0, 800)).toBe(false);
  });

  it('compact shows only the current question and the dots, unless the earlier answers are open', () => {
    const rows = [{ key: 'demo' }, { key: 'p-a' }, { key: 'free-1' }, { key: 'current' }, { key: 'typing' }];
    expect(selectRows(rows, true, false).map((r) => r.key)).toEqual(['current', 'typing']);
    expect(selectRows(rows, true, true)).toHaveLength(5);
    expect(selectRows(rows, false, false)).toHaveLength(5);
  });

  it('escalation and verdict screens show at once (no typing dots); normal questions do not', () => {
    expect(isImmediate('redflag')).toBe(true);
    expect(isImmediate('caution')).toBe(true);
    expect(isImmediate('questions')).toBe(false);
    expect(isImmediate('moving')).toBe(false);
  });

  it('the keyboard lifts the sheet (composer) on iOS by its height; Android resizes the window itself, so no extra lift', () => {
    expect(composerBottomOffset('ios', 336)).toBe(336);
    expect(composerBottomOffset('ios', -5)).toBe(0);
    expect(composerBottomOffset('android', 336)).toBe(0);
  });
});

describe('wiring boundaries', () => {
  const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', 'src', ...p), 'utf8');

  it('SceneHost keeps the sheet, SOS, the doctor button, progress and snaps untouched', () => {
    const host = read('ui', 'SceneHost.tsx');
    expect(host).toContain('<SosButton />');
    expect(host).toContain("t('scene.talkDoctor')");
    expect(host).toContain('ProgressFill');
    expect(host).toContain("snapTo('min')"); // the "See the body" pill uses the sheet's own snap
    expect(read('ui', 'GlassSheet.tsx')).not.toMatch(/chat\//);
  });

  it('GlassSheet and the gate are not modified by the chat wiring', () => {
    expect(read('ui', 'GlassSheet.tsx')).not.toContain('chatUi');
    for (const f of fs.readdirSync(path.join(__dirname, '..', 'src', 'gate')).filter((x) => /\.tsx?$/.test(x))) expect(read('gate', f)).not.toContain('chat/');
  });
});
