import { onlyEnabled } from './support/regions';
import * as fs from 'fs';
import * as path from 'path';
import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import Basics from '../src/app/report/basics';
import { STREAM_RED_FLAG, forceChatUiForTests } from '../src/chat/config';
import { BOTTOM_ANCHOR, composerAllowed, composerBottomOffset, isCompact, isImmediate, selectRows } from '../src/chat/live/helpers';
import { AiOrb } from '../src/chat/live/AiOrb';
import { LiveComposer } from '../src/chat/live/LiveComposer';
import { NOT_SURE_ID, QuestionBlock } from '../src/chat/live/QuestionBlock';
import { MAX_STREAM_MS, WORD_MS, streamDuration, wordOpacity } from '../src/chat/live/StreamingText';
import { TYPING_UI_MS } from '../src/chat/motion';
import { SeeBodyPill } from '../src/chat/live/SeeBodyPill';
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
const hosted = (el: React.ReactElement) => <SceneHostContext.Provider value>{el}</SceneHostContext.Provider>;
const draft = () => useScene.getState().draft;

beforeEach(() => {
  jest.useFakeTimers();
  useSession.getState().reset();
  useScene.setState({ sheet: null, freeTexts: [], draft: null, processing: false });
});
afterEach(() => {
  forceChatUiForTests(null);
  jest.useRealTimers();
});

describe('QuestionBlock: one horizontal row of chips under the assistant message', () => {
  const q = discriminatorQuestions('en')[0];

  it('the options, Not sure and Skip are one horizontally scrolling row, no attach, the question text is shown', () => {
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={() => undefined} reduceMotion />);
    const row = tree.root.findAll((n) => (n.type as unknown) === 'ScrollView' && n.props.horizontal === true);
    expect(row).toHaveLength(1);
    expect(labels(row[0])).toEqual(['Yes', 'No', 'Not sure', 'Skip']);
    expect(row[0].props.showsHorizontalScrollIndicator).toBe(false);
    expect(json(tree)).toContain(q.text);
  });

  it('no message box around (older screens, tests): the tap answers at once, a double tap once', () => {
    const calls: [string | null, string][] = [];
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={(id, s) => calls.push([id, s])} reduceMotion />);
    const yes = button(tree, 'Yes');
    act(() => yes.props.onPress());
    act(() => yes.props.onPress());
    act(() => button(tree, 'No').props.onPress());
    expect(calls).toEqual([['yes', 'chip']]);
  });

  it('inside the sheet: a tap only PICKS the answer (it shows in the message box); nothing is saved until Send', () => {
    const calls: unknown[] = [];
    const tree = render(hosted(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={(id, s) => calls.push([id, s])} reduceMotion />));
    press(tree, 'Yes');
    expect(calls).toEqual([]);
    expect(draft()).toMatchObject({ questionId: q.questionId, id: 'yes', optionId: 'yes', source: 'chip', label: 'Yes' });
    expect(button(tree, 'Yes').props.accessibilityState.selected).toBe(true);
    expect(json(tree)).toContain(t('chat.pressSend'));
  });

  it('picking another chip replaces the pick; tapping the same chip again takes it out', () => {
    const tree = render(hosted(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={() => undefined} reduceMotion />));
    press(tree, 'Yes');
    press(tree, 'No');
    expect(draft()?.id).toBe('no');
    press(tree, 'No');
    expect(draft()).toBeNull();
  });

  it('Send saves through the same handler, once, at once; a second Send does nothing', () => {
    const calls: unknown[] = [];
    const tree = render(hosted(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={(id, s) => calls.push([id, s])} reduceMotion />));
    press(tree, 'No');
    expect(useScene.getState().sendDraft()).toBe(true);
    expect(useScene.getState().sendDraft()).toBe(false);
    expect(calls).toEqual([['no', 'chip']]);
    expect(draft()).toBeNull();
  });

  it('Not sure and Skip are picks that save null (unknown), never an option', () => {
    const calls: unknown[] = [];
    const tree = render(hosted(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={(id, s) => calls.push([id, s])} reduceMotion />));
    press(tree, 'Not sure');
    expect(draft()).toMatchObject({ id: NOT_SURE_ID, optionId: null, source: 'not_sure', label: t('answer.notSure') });
    useScene.getState().sendDraft();
    press(tree, 'Skip');
    expect(draft()).toMatchObject({ optionId: null, source: 'skip' });
    useScene.getState().sendDraft();
    expect(calls).toEqual([[null, 'not_sure'], [null, 'skip']]);
  });

  it('a new question clears the old pick', () => {
    const tree = render(hosted(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={() => undefined} reduceMotion />));
    press(tree, 'Yes');
    act(() => useScene.getState().setSheet({ contentKey: 'next', ownIds: [], node: null, chat: { question: { ...narrowingLive(q, YN).chat, id: 'another' } } }));
    expect(draft()).toBeNull();
  });

  it('red-flag questions never show Skip, even if the object says allow_skip', () => {
    for (const rq of dangerQuestions().filter((x) => x.type === 'yesno' || x.type === 'chooseone')) {
      const lq = dangerLive(rq);
      const tampered = { ...lq, chat: { ...lq.chat, allow_skip: true } as ChatQuestion };
      const tree = render(<QuestionBlock lq={tampered} onChoose={() => undefined} reduceMotion />);
      expect(labels(tree.root)).not.toContain('Skip');
      expect(labels(tree.root)).toContain('Not sure');
    }
  });

  it('a saved answer shows as selected when the question is shown again (back navigation)', () => {
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} selectedId="no" onChoose={() => undefined} reduceMotion />);
    expect(button(tree, 'No').props.accessibilityState.selected).toBe(true);
    expect(button(tree, 'Yes').props.accessibilityState.selected).toBe(false);
    const sure = render(<QuestionBlock lq={narrowingLive(q, YN)} selectedId={NOT_SURE_ID} onChoose={() => undefined} reduceMotion />);
    expect(button(sure, 'Not sure').props.accessibilityState.selected).toBe(true);
  });

  it("changeable: an answered question is the patient's bubble (with avatar) and Change; Change opens the chips, the new answer is saved by the same handler", () => {
    const calls: unknown[] = [];
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} selectedId="yes" changeable onChoose={(id, s) => calls.push([id, s])} reduceMotion />);
    expect(labels(tree.root)).toEqual(['Change']);
    expect(json(tree)).toContain('Yes');
    expect(json(tree)).toContain('person'); // the patient's avatar
    press(tree, 'Change');
    expect(labels(tree.root)).toContain('No');
    press(tree, 'No');
    expect(calls).toEqual([['no', 'chip']]);
  });

  it('not changeable: no Change control', () => {
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={() => undefined} reduceMotion />);
    expect(labels(tree.root)).not.toContain('Change');
  });

  it('disabled chips pick and save nothing', () => {
    const calls: unknown[] = [];
    const tree = render(hosted(<QuestionBlock lq={narrowingLive(q, YN)} disabled onChoose={() => calls.push(1)} reduceMotion />));
    press(tree, 'Yes');
    expect(calls).toHaveLength(0);
    expect(draft()).toBeNull();
  });

  it('long Urdu text and big fonts: chips and bubbles wrap (no line cap below 6, no fixed heights)', () => {
    const urdu = 'یہ ایک بہت لمبا عبوری سوال ہے جو بڑے فونٹ اور دائیں سے بائیں لکھائی میں درست طرح لپٹنا چاہیے، کٹنا نہیں چاہیے۔';
    const lq = narrowingLive({ ...q, text: urdu }, { yes: 'جی ہاں، یہ بالکل ایسا ہی ہے اور مجھے درد ہوتا ہے', no: 'جی نہیں' });
    const tree = render(<QuestionBlock lq={lq} onChoose={() => undefined} reduceMotion />);
    expect(json(tree)).toContain(urdu);
    for (const node of tree.root.findAll((n) => (n.type as unknown) === 'Text')) {
      if (node.props.numberOfLines !== undefined) expect(node.props.numberOfLines).toBeGreaterThanOrEqual(6);
    }
    for (const f of ['QuestionBlock.tsx', 'LiveComposer.tsx', 'SeeBodyPill.tsx', 'EarlierHandle.tsx', 'StreamingText.tsx']) {
      const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'chat', 'live', f), 'utf8');
      expect(src).not.toMatch(/(^|[^a-zA-Z])height: \d/m); // only minHeight / maxHeight / square buttons
    }
  });

  it('the list is bottom-anchored (no big empty gap above the options)', () => {
    expect(BOTTOM_ANCHOR).toEqual({ flexGrow: 1, justifyContent: 'flex-end' });
    expect(fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'SceneHost.tsx'), 'utf8')).toContain('bottomAnchor: BOTTOM_ANCHOR');
  });
});

describe('a new question: dots first, then it streams in the same bubble, then the options', () => {
  const q = discriminatorQuestions('en')[0];
  const words = q.text.split(/\s+/).filter(Boolean);
  /** The word views of a streaming question (empty when the text is plain). */
  const wordViews = (tree: Tree) => {
    const box = tree.root.findAll((n) => (n.type as unknown) === 'View' && n.props?.testID === 'streaming-text' && n.props.accessible === true);
    return box.flatMap((b) => b.findAll((n) => (n.type as unknown) === 'Animated.View' && n.props.style?.opacity !== undefined));
  };
  const dots = (tree: Tree) => tree.root.findAll((n) => n.props?.accessibilityLabel === t('chat.typing') && n.props.accessibilityLiveRegion === 'polite');
  const chipsBox = (tree: Tree) => tree.root.findAll((n) => (n.type as unknown) === 'View' && n.props.pointerEvents !== undefined && n.findAllByType('ScrollView' as never).length > 0).slice(-1)[0];
  const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

  it('first three dots in the message bubble (no text yet, options not usable), then the question streams in word by word in that same bubble', () => {
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={() => undefined} reduceMotion={false} />);
    expect(dots(tree).length).toBeGreaterThan(0);
    expect(wordViews(tree)).toHaveLength(0); // not streaming yet
    expect(chipsBox(tree).props.pointerEvents).toBe('none');
    wait(TYPING_UI_MS + 20);
    expect(dots(tree)).toHaveLength(0); // the dots are gone: the question took their place
    expect(wordViews(tree).length).toBe(words.length);
    expect(chipsBox(tree).props.pointerEvents).toBe('none'); // still being read
    wait(streamDuration(words.length) + 300);
    expect(chipsBox(tree).props.pointerEvents).toBe('auto'); // the options come last
  });

  it('there is one assistant bubble: the dots and the question are in it, not in two rows', () => {
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={() => undefined} reduceMotion={false} />);
    const bubbles = () => tree.root.findAll((n) => (n.type as unknown) === 'View' && n.props?.accessibilityLabel === q.text && n.props.accessible === true && n.props.testID === undefined);
    const before = bubbles().length;
    wait(TYPING_UI_MS + 20);
    expect(bubbles().length).toBe(before); // the same one bubble, only its content changed
    expect(before).toBe(1);
  });

  it('the screen reader gets the whole question from the start (the bubble carries it as its label)', () => {
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={() => undefined} reduceMotion={false} />);
    expect(tree.root.findAll((n) => n.props?.accessibilityLabel === q.text).length).toBeGreaterThan(0);
  });

  it('the orb works only while the dots show', () => {
    render(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={() => undefined} reduceMotion={false} />);
    expect(useScene.getState().processing).toBe(true);
    wait(TYPING_UI_MS + 20);
    expect(useScene.getState().processing).toBe(false);
  });

  it('red-flag questions get the dots too, then appear whole (NOT streamed), and the options follow at once', () => {
    expect(STREAM_RED_FLAG).toBe(false);
    const rq = dangerQuestions().find((x) => x.type === 'yesno')!;
    const tree = render(<QuestionBlock lq={dangerLive(rq)} onChoose={() => undefined} reduceMotion={false} />);
    expect(dots(tree).length).toBeGreaterThan(0);
    wait(TYPING_UI_MS + 20);
    expect(wordViews(tree)).toHaveLength(0);
    expect(json(tree)).toContain(rq.text);
    expect(chipsBox(tree).props.pointerEvents).toBe('auto');
  });

  it('reduce motion: no dots, no streaming, the question and its options are simply there', () => {
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} onChoose={() => undefined} reduceMotion />);
    expect(dots(tree)).toHaveLength(0);
    expect(wordViews(tree)).toHaveLength(0);
    expect(json(tree)).toContain(q.text);
    expect(chipsBox(tree).props.pointerEvents).toBe('auto');
  });

  it('a question that is already answered (back navigation, a changeable row) has no intro', () => {
    const tree = render(<QuestionBlock lq={narrowingLive(q, YN)} selectedId="yes" changeable onChoose={() => undefined} reduceMotion={false} />);
    expect(dots(tree)).toHaveLength(0);
  });

  it('pace: slow enough to read like the reference (about 110 ms a word, up to 5 s); a 12-word question takes over a second', () => {
    expect(WORD_MS).toBeGreaterThanOrEqual(100);
    expect(streamDuration(12)).toBeGreaterThan(1000);
    expect(streamDuration(12)).toBeLessThan(2000);
    expect(MAX_STREAM_MS).toBe(5000);
  });

  it('the dots last long enough to be seen', () => {
    expect(TYPING_UI_MS).toBeGreaterThanOrEqual(800);
  });

  it('each word fades in softly, several words at once', () => {
    expect(wordOpacity(0, 0)).toBe(0);
    expect(wordOpacity(5, 0)).toBe(1);
    expect(wordOpacity(1, 0)).toBeGreaterThan(0);
    expect(wordOpacity(1, 0)).toBeLessThan(1);
    expect(wordOpacity(3, 10)).toBe(0);
    expect(wordOpacity(2, 0)).toBeLessThan(1); // the edge is wider than one word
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
    useSession.getState().reset();
    forceChatUiForTests(true);
    const tree = render(<Basics />);
    press(tree, t('basics.today'));
    press(tree, t('chat.change'));
    press(tree, t('basics.thisWeek'));
    const changed = useSession.getState().answers.filter((a) => a.questionId === 'Q_BASICS_WHEN');
    expect(changed).toEqual(old.filter((a) => a.questionId === 'Q_BASICS_WHEN'));
    expect(changed[0]).toMatchObject({ state: 'answered', value: 'this_week' });
  });

  it('in the shared sheet: pick a chip, press Send, and the same answer is saved as the old row saved', () => {
    const old = run(false, [t('basics.thisWeek')]);
    useSession.getState().reset();
    forceChatUiForTests(true);
    function SheetNode() {
      return <>{useScene((s) => s.sheet?.node)}</>;
    }
    const tree = render(
      hosted(
        <>
          <Basics />
          <SheetNode />
        </>,
      ),
    );
    press(tree, t('basics.thisWeek'));
    expect(useSession.getState().answers).toHaveLength(0); // only picked, not sent
    act(() => {
      useScene.getState().sendDraft();
    });
    expect(useSession.getState().answers).toEqual(old);
  });

  it('the draft label of the live app stays', () => {
    forceChatUiForTests(true);
    expect(json(render(<Basics />))).toContain(t('followUp.placeholderTag'));
  });

  it('the old UI is untouched with the flag off: its chips are still the old rows', () => {
    forceChatUiForTests(false);
    const tree = render(<Basics />);
    // (outside the shared sheet the route also draws its own Back chip)
    expect(labels(tree.root).filter((l) => l !== t('live.back'))).toEqual([t('basics.today'), t('basics.thisWeek'), t('basics.longer'), t('answer.notSure')]);
  });
});

describe('message box (composer)', () => {
  const q = discriminatorQuestions('en')[0];
  const free = (type: ChatQuestion['type'], allow: boolean): ChatQuestion => ({ ...narrowingLive(q, YN).chat, type, allow_free_text: allow });
  const pick = (id: string, label: string) => ({ questionId: 'q', id, optionId: id, source: 'chip' as const, label, commit: () => undefined });
  const box = (props: Partial<React.ComponentProps<typeof LiveComposer>> = {}) =>
    render(<LiveComposer draft={null} canType onSendDraft={() => undefined} onSendText={() => undefined} reduceMotion {...props} />);
  const input = (tree: Tree) => tree.root.findByType('TextInput' as never);
  const sendable = (tree: Tree) => tree.root.findAll((n) => n.props.pointerEvents === 'auto').length > 0;

  it('flags decide where TYPING is allowed: off live, on in dev, never on red-flag without its own flag', () => {
    const live = { composer: false, redFlag: false };
    const dev = { composer: true, redFlag: false };
    const devRed = { composer: true, redFlag: true };
    expect(composerAllowed(free('basics', true), 'shoulder_left', live)).toBe(false);
    expect(composerAllowed(free('basics', true), 'shoulder_left', dev)).toBe(true);
    expect(composerAllowed(free('narrowing', false), 'shoulder_left', dev)).toBe(false);
    expect(composerAllowed(free('red_flag', true), 'shoulder_left', dev)).toBe(false);
    expect(composerAllowed(free('red_flag', true), 'shoulder_left', devRed)).toBe(true);
    expect(composerAllowed(null, 'shoulder_left', dev)).toBe(false);
  });

  it('chat entry fails closed: no typing for a region that is not enabled, an unknown id, or no region', () => {
    const restore = onlyEnabled('shoulder');
    const dev = { composer: true, redFlag: false };
    expect(composerAllowed(free('basics', true), 'shoulder_left', dev)).toBe(true);
    for (const id of ['knee_left', 'neck', 'typo_left', 'shoulder', '', null, undefined]) {
      expect(composerAllowed(free('basics', true), id, dev)).toBe(false);
    }
    restore();
  });

  it('the placeholder is "Write in your own words…" where typing is allowed, and points at the chips where it is not', () => {
    expect(input(box({ canType: true })).props.placeholder).toBe(`${t('chat.writeIn')}…`);
    const locked = box({ canType: false });
    expect(input(locked).props.placeholder).toBe(`${t('chat.chooseAnswer')}…`);
    expect(input(locked).props.editable).toBe(false);
  });

  it('no attach icon, and Send cannot be used until there is a pick or text', () => {
    const tree = box();
    expect(json(tree)).not.toContain('attach');
    expect(sendable(tree)).toBe(false);
  });

  it('a picked answer appears in the box and can be sent once', () => {
    const sent: string[] = [];
    const tree = box({ draft: pick('yes', 'Yes'), onSendDraft: () => sent.push('draft') });
    expect(input(tree).props.value).toBe('Yes');
    expect(sendable(tree)).toBe(true);
    const onPress = button(tree, t('chat.send')).props.onPress as () => void;
    act(() => onPress());
    act(() => onPress()); // a stale second tap
    expect(sent).toEqual(['draft']);
  });

  it('typing over a picked answer takes the pick out of the box', () => {
    useScene.setState({ draft: pick('yes', 'Yes') });
    const tree = box({ draft: useScene.getState().draft });
    act(() => input(tree).props.onChangeText('something else'));
    expect(useScene.getState().draft).toBeNull();
  });

  it('typed text (dev): sent once, then the box clears', () => {
    const sent: string[] = [];
    const tree = box({ onSendText: (x) => sent.push(x) });
    act(() => input(tree).props.onChangeText('   '));
    expect(sendable(tree)).toBe(false);
    act(() => input(tree).props.onChangeText('it hurts at night'));
    const onPress = button(tree, t('chat.send')).props.onPress as () => void;
    act(() => onPress());
    act(() => onPress());
    expect(sent).toEqual(['it hurts at night']);
    expect(input(tree).props.value).toBe('');
  });

  it('while the assistant is processing, Send is disabled, typing is off and the orb announces it', () => {
    const tree = box({ draft: pick('yes', 'Yes'), processing: true });
    expect(button(tree, t('chat.send')).props.disabled).toBe(true);
    expect(tree.root.findAll((n) => n.props.accessibilityLabel === t('chat.typing') && n.props.accessibilityLiveRegion === 'polite').length).toBeGreaterThan(0);
    expect(input(tree).props.editable).toBe(false);
  });

  it('compact: the box shrinks to one line', () => {
    expect(input(box({ compact: true })).props.multiline).toBe(false);
  });

  it('a submitted text records unknown (never false) and shows the user bubble with the demo line', () => {
    forceChatUiForTests(true);
    render(hosted(<Basics />));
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

describe('"See the body" sits in the message-box row', () => {
  it('as an icon button with its label for screen readers, 48 wide', () => {
    const tree = render(<SeeBodyPill iconOnly onPress={() => undefined} />);
    expect(labels(tree.root)).toEqual([t('chat.seeBody')]);
    expect(json(tree)).not.toContain(`"${t('chat.seeBody')}"</`); // no visible text, only the label
  });
});

describe('the assistant orb', () => {
  it('is built from theme colours only and animates only transforms/opacity', () => {
    const idle = render(<AiOrb reduceMotion />);
    expect(idle.root.findAll((n) => (n.type as unknown) === 'LinearGradient')).toHaveLength(2);
    // it wobbles (squash and stretch), swirls (orbiting disc and glint) and turns
    const orb = fs.readFileSync(path.join(__dirname, '..', 'src', 'chat', 'live', 'AiOrb.tsx'), 'utf8');
    for (const part of ['scaleX', 'scaleY', 'translateX', 'translateY', 'rotate']) expect(orb).toContain(part);
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'chat', 'live', 'AiOrb.tsx'), 'utf8');
    expect(src).toMatch(/rotate/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    // green, from the app palette (accent and safe), not purple
    expect(src).toContain('colors.accentFrom');
    expect(src).toContain('colors.safe');
    expect(src).not.toContain('colors.ai');
  });

  it('says it is working only while processing', () => {
    const idle = render(<AiOrb reduceMotion />);
    expect(idle.root.findAll((n) => n.props.accessibilityLabel === t('chat.typing'))).toHaveLength(0);
    const busy = render(<AiOrb processing reduceMotion />);
    expect(busy.root.findAll((n) => n.props.accessibilityLabel === t('chat.typing')).length).toBeGreaterThan(0);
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

  it('the keyboard lifts the sheet (message box) on iOS by its height; Android resizes the window itself', () => {
    expect(composerBottomOffset('ios', 336)).toBe(336);
    expect(composerBottomOffset('ios', -5)).toBe(0);
    expect(composerBottomOffset('android', 336)).toBe(0);
  });

  it('the typing flag reaches the store for the orb', () => {
    act(() => useScene.getState().setProcessing(true));
    expect(useScene.getState().processing).toBe(true);
    act(() => useScene.getState().setProcessing(false));
    expect(useScene.getState().processing).toBe(false);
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
    // the only file in gate/ that knows the chat is the questionnaire's presentation (commit d); the evaluator, rules and session code do not
    for (const f of fs.readdirSync(path.join(__dirname, '..', 'src', 'gate')).filter((x) => /\.tsx?$/.test(x) && x !== 'SafetyQuestionnaire.tsx')) expect(read('gate', f)).not.toContain('chat/');
  });
});
