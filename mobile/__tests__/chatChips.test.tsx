import { act, create } from 'react-test-renderer';
import { ConfirmMatchBubble } from '../src/chat/ConfirmMatchBubble';
import { movementFixture, narrowingFixture, redFlagBadFlagsFixture, redFlagFixture } from '../src/chat/fixtures/chatFixtures';
import { OptionChips } from '../src/chat/OptionChips';
import type { AnswerEvent, MatchResult } from '../src/chat/types';
import { WriteInChip, canSend } from '../src/chat/WriteInChip';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Tree = ReturnType<typeof create>;
const render = (el: React.ReactElement): Tree => {
  let tree!: Tree;
  act(() => {
    tree = create(el);
  });
  return tree;
};
const buttons = (tree: Tree) => tree.root.findAll((n) => (n.type as unknown) === 'Pressable');
const labels = (tree: Tree) => buttons(tree).map((b) => b.props.accessibilityLabel as string);
const button = (tree: Tree, label: string) => {
  const b = buttons(tree).find((x) => x.props.accessibilityLabel === label);
  if (!b) throw new Error(`no button "${label}" in ${labels(tree).join(' | ')}`);
  return b;
};
const press = (tree: Tree, label: string) => act(() => button(tree, label).props.onPress());

describe('OptionChips', () => {
  it('red-flag question: no Skip, even if the fixture says allow_skip true; Not sure is there', () => {
    expect(redFlagBadFlagsFixture.allow_skip).toBe(true);
    const tree = render(<OptionChips question={redFlagBadFlagsFixture} onAnswer={() => undefined} reduceMotion />);
    expect(labels(tree)).not.toContain('Skip');
    expect(labels(tree)).toContain('Not sure');
  });

  it('narrowing and movement questions show Skip; red-flag free text follows the fixture and the flag (on by default after T17)', () => {
    expect(labels(render(<OptionChips question={narrowingFixture} onAnswer={() => undefined} reduceMotion />))).toContain('Skip');
    expect(labels(render(<OptionChips question={movementFixture} onAnswer={() => undefined} reduceMotion />))).toContain('Skip');
    const red = render(<OptionChips question={redFlagBadFlagsFixture} onWriteIn={() => undefined} onAnswer={() => undefined} reduceMotion />);
    expect(labels(red)).toContain('Write in your own words');
    const redOff = render(<OptionChips question={redFlagBadFlagsFixture} freeTextOnRedFlag={false} onWriteIn={() => undefined} onAnswer={() => undefined} reduceMotion />);
    expect(labels(redOff)).not.toContain('Write in your own words');
    const redOn = render(<OptionChips question={redFlagFixture} freeTextOnRedFlag onWriteIn={() => undefined} onAnswer={() => undefined} reduceMotion />);
    expect(labels(redOn)).not.toContain('Write in your own words'); // the fixture itself says no free text
    const redBadOn = render(<OptionChips question={redFlagBadFlagsFixture} freeTextOnRedFlag onWriteIn={() => undefined} onAnswer={() => undefined} reduceMotion />);
    expect(labels(redBadOn)).toContain('Write in your own words');
    expect(labels(redBadOn)).not.toContain('Skip');
  });

  it('Write in your own words is the last chip', () => {
    const tree = render(<OptionChips question={narrowingFixture} onWriteIn={() => undefined} onAnswer={() => undefined} reduceMotion />);
    const l = labels(tree);
    expect(l[l.length - 1]).toBe('Write in your own words');
  });

  it('a chip tap emits one chip event; a double tap still emits once', () => {
    const events: AnswerEvent[] = [];
    const tree = render(<OptionChips question={narrowingFixture} onAnswer={(e) => events.push(e)} reduceMotion />);
    press(tree, 'Yes');
    press(tree, 'Yes');
    press(tree, 'No');
    expect(events).toEqual([{ questionId: narrowingFixture.id, optionId: 'yes', source: 'chip', rawText: null }]);
  });

  it('Not sure and Skip give events with no option (unknown), never an option value', () => {
    const a: AnswerEvent[] = [];
    press(render(<OptionChips question={narrowingFixture} onAnswer={(e) => a.push(e)} reduceMotion />), 'Not sure');
    const b: AnswerEvent[] = [];
    press(render(<OptionChips question={narrowingFixture} onAnswer={(e) => b.push(e)} reduceMotion />), 'Skip');
    expect(a[0]).toMatchObject({ source: 'not_sure', optionId: null });
    expect(b[0]).toMatchObject({ source: 'skip', optionId: null });
  });

  it('chips are disabled and emit nothing while the typing dots show', () => {
    const events: AnswerEvent[] = [];
    const tree = render(<OptionChips question={narrowingFixture} disabled onAnswer={(e) => events.push(e)} reduceMotion />);
    for (const b of buttons(tree)) expect(b.props.disabled).toBe(true);
    press(tree, 'Yes');
    expect(events).toHaveLength(0);
  });
});

describe('WriteInChip', () => {
  const open = (onSubmit: (t: string) => void) => {
    const tree = render(<WriteInChip onSubmit={onSubmit} reduceMotion />);
    press(tree, 'Write in your own words');
    return tree;
  };
  const type = (tree: Tree, text: string) => act(() => tree.root.findByType('TextInput' as never).props.onChangeText(text));

  it('whitespace is not sendable', () => {
    expect(canSend('')).toBe(false);
    expect(canSend('   \n')).toBe(false);
    expect(canSend(' pain ')).toBe(true);
  });

  it('Send is disabled until there is text, then submits the text exactly once', () => {
    const sent: string[] = [];
    const tree = open((t) => sent.push(t));
    expect(button(tree, 'Send').props.disabled).toBe(true);
    type(tree, '   ');
    expect(button(tree, 'Send').props.disabled).toBe(true);
    type(tree, 'It hurts at night ');
    expect(button(tree, 'Send').props.disabled).toBe(false);
    press(tree, 'Send');
    press(tree, 'Send');
    expect(sent).toEqual(['It hurts at night ']);
  });

  it('the attach icon is decoration unless an attach action is given', () => {
    const tree = open(() => undefined);
    expect(labels(tree)).not.toContain('Attach');
    const withAttach = render(<WriteInChip onSubmit={() => undefined} onAttach={() => undefined} reduceMotion />);
    press(withAttach, 'Write in your own words');
    expect(labels(withAttach)).toContain('Attach');
  });
});

describe('ConfirmMatchBubble', () => {
  const handlers = () => {
    const calls: string[] = [];
    return {
      calls,
      onConfirm: (id: string) => calls.push(`confirm:${id}`),
      onChange: () => calls.push('change'),
      onNone: () => calls.push('none'),
      onSos: () => calls.push('sos'),
      onTalkDoctor: () => calls.push('doctor'),
    };
  };
  const match = (over: Partial<MatchResult>): MatchResult => ({ optionId: 'no', confidence: 0.8, needsConfirm: true, redFlagHit: false, ...over });

  it('offers Yes / Change / None of these; None and Change are one tap, double tap answers once', () => {
    const h = handlers();
    const tree = render(<ConfirmMatchBubble question={narrowingFixture} rawText="not really" match={match({})} {...h} />);
    expect(labels(tree)).toEqual(['Yes: No', 'Change', 'None of these']);
    press(tree, 'None of these');
    press(tree, 'None of these');
    press(tree, 'Change');
    expect(h.calls).toEqual(['none']);
  });

  it('Yes confirms the matched option', () => {
    const h = handlers();
    const tree = render(<ConfirmMatchBubble question={narrowingFixture} rawText="nope" match={match({})} {...h} />);
    press(tree, 'Yes: No');
    expect(h.calls).toEqual(['confirm:no']);
  });

  it('red-flag question: the confirm is the explicit tap on the matched option, even if needsConfirm is false', () => {
    const h = handlers();
    const tree = render(<ConfirmMatchBubble question={redFlagFixture} rawText="nothing like that" match={match({ needsConfirm: false })} {...h} />);
    expect(labels(tree)).toEqual(['No', 'Change', 'None of these']);
    expect(h.calls).toEqual([]);
    press(tree, 'No');
    expect(h.calls).toEqual(['confirm:no']);
  });

  it('text that matched nothing offers only Change and None of these', () => {
    const tree = render(<ConfirmMatchBubble question={narrowingFixture} rawText="hmm" match={match({ optionId: null, confidence: 0 })} {...handlers()} />);
    expect(labels(tree)).toEqual(['Change', 'None of these']);
  });

  it('red-flag hit shows only the escalation prompt (SOS + Talk to a doctor) and bypasses the normal flow', () => {
    const h = handlers();
    const tree = render(<ConfirmMatchBubble question={redFlagFixture} rawText="crushing chest pain" match={match({ redFlagHit: true })} {...h} />);
    expect(labels(tree)).toEqual(['Call 1122', 'Talk to a doctor now']);
    expect(JSON.stringify(tree.toJSON())).toContain('Please see a doctor now');
    press(tree, 'Call 1122');
    press(tree, 'Talk to a doctor now');
    expect(h.calls).toEqual(['sos', 'doctor']);
  });
});
