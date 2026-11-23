import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import { feelFromIds, movementFeelLive, movementTryLive } from '../src/chat/liveAdapters';
import { MovementNote } from '../src/chat/MovementNote';
import { QuestionBlock } from '../src/chat/live/QuestionBlock';
import { t } from '../src/i18n';
import { MOVEMENTS } from '../src/movement/movements';
import { buildMovementResult } from '../src/movement/result';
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
const press = (tree: Tree, label: string) =>
  act(() => {
    const b = pressables(tree.root).find((x) => x.props.accessibilityLabel === label);
    if (!b) throw new Error(`no button "${label}" in ${labels(tree.root).join(' | ')}`);
    b.props.onPress();
  });
const hosted = (el: React.ReactElement) => <SceneHostContext.Provider value>{el}</SceneHostContext.Provider>;
const draft = () => useScene.getState().draft;

const m = { id: MOVEMENTS[0].id, name: 'Raise your arm sideways' };
const feel = movementFeelLive(m, { title: 'What did you feel?', noPain: 'No pain', pain: 'Pain', weak: 'Weak', couldNot: 'Could not do it' });

beforeEach(() => useScene.setState({ sheet: null, freeTexts: [], draft: null, processing: false }));

describe('movement: what was felt (several answers at once)', () => {
  it('feelings give exactly the movement result the old Done / No pain buttons gave', () => {
    // old: noPain -> felt, nothing; otherwise pain / weak / couldNot from what was picked; Not sure and Skip -> unknown
    expect(buildMovementResult(m.id, feelFromIds(['noPain']))).toEqual(buildMovementResult(m.id, { kind: 'felt', pain: false, weak: false, couldNot: false }));
    expect(buildMovementResult(m.id, feelFromIds(['pain', 'weak']))).toEqual(buildMovementResult(m.id, { kind: 'felt', pain: true, weak: true, couldNot: false }));
    expect(buildMovementResult(m.id, feelFromIds(['couldNot']))).toEqual(buildMovementResult(m.id, { kind: 'felt', pain: false, weak: false, couldNot: true }));
    for (const kind of ['unsure', 'skip'] as const) {
      const r = buildMovementResult(m.id, { kind });
      expect(r.state).toBe('unknown'); // the movement format marks it unknown by state, whatever the flags hold
    }
  });

  it('several feelings are picked into the message box, then sent once', () => {
    const sent: string[][] = [];
    const tree = render(hosted(<QuestionBlock lq={feel} onChoose={() => undefined} onChooseMany={(ids) => sent.push(ids)} reduceMotion />));
    press(tree, 'Pain');
    press(tree, 'Weak');
    expect(draft()).toMatchObject({ id: 'pain+weak', label: 'Pain, Weak' });
    expect(sent).toEqual([]); // not sent yet
    expect(useScene.getState().sendDraft()).toBe(true);
    expect(useScene.getState().sendDraft()).toBe(false);
    expect(sent).toEqual([['pain', 'weak']]);
  });

  it('"No pain" stands alone: it replaces the others, and picking a feeling takes it out', () => {
    const tree = render(hosted(<QuestionBlock lq={feel} onChoose={() => undefined} onChooseMany={() => undefined} reduceMotion />));
    press(tree, 'Pain');
    press(tree, 'No pain');
    expect(draft()?.id).toBe('noPain');
    press(tree, 'Weak');
    expect(draft()?.id).toBe('weak');
    press(tree, 'Weak'); // picking it again takes it out
    expect(draft()).toBeNull();
  });

  it('Not sure and Skip are single picks that save unknown, never a feeling', () => {
    const calls: unknown[] = [];
    const tree = render(hosted(<QuestionBlock lq={feel} onChoose={(id, s) => calls.push([id, s])} onChooseMany={() => calls.push('many')} reduceMotion />));
    press(tree, 'Pain');
    press(tree, 'Not sure');
    expect(draft()).toMatchObject({ optionId: null, source: 'not_sure' });
    useScene.getState().sendDraft();
    press(tree, 'Skip');
    useScene.getState().sendDraft();
    expect(calls).toEqual([[null, 'not_sure'], [null, 'skip']]);
  });

  it('saved feelings show as selected when the movement is shown again', () => {
    const tree = render(<QuestionBlock lq={feel} selectedIds={['pain', 'weak']} onChoose={() => undefined} reduceMotion />);
    const on = (l: string) => pressables(tree.root).find((b) => b.props.accessibilityLabel === l)?.props.accessibilityState.selected;
    expect([on('Pain'), on('Weak'), on('No pain')]).toEqual([true, true, false]);
  });

  it('no message box around: a tap answers at once with that one feeling', () => {
    const sent: string[][] = [];
    const tree = render(<QuestionBlock lq={feel} onChoose={() => undefined} onChooseMany={(ids) => sent.push(ids)} reduceMotion />);
    press(tree, 'Weak');
    expect(sent).toEqual([['weak']]);
  });
});

describe('movement: trying it, and the note before it', () => {
  const tryQ = movementTryLive({ ...m, instruction: 'Lift the arm out to the side.' }, { tried: t('movement.tried') });

  it('"I tried it" and Skip only (no Not sure), and the text carries the name and the instruction', () => {
    const tree = render(<QuestionBlock lq={tryQ} onChoose={() => undefined} reduceMotion />);
    expect(labels(tree.root)).toEqual([t('movement.tried'), t('movement.skip')]);
    const text = JSON.stringify(tree.toJSON());
    expect(text).toContain('Raise your arm sideways');
    expect(text).toContain('Lift the arm out to the side.');
  });

  it('the pre-movement note is placeholder text marked as awaiting clinician review', () => {
    const text = JSON.stringify(render(<MovementNote />).toJSON());
    expect(text).toContain(t('chat.movementNote'));
    expect(text).toContain(t('chat.movementNoteTag'));
    expect(t('chat.movementNoteTag')).toMatch(/awaiting clinician review/);
  });
});
