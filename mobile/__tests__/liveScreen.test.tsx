// These are narrowing/UI unit tests with an injected gate; see safetyIntegration.test.tsx for the real gate.
jest.mock('../src/gate/sessionEvaluator', () => ({
  evaluateStoredSessionGate: (answers: unknown[]) => jest.requireActual('../src/gate/stub').evaluateStub(answers),
}));
jest.mock('../src/flow/SafeGuard', () => ({ SafeGuard: jest.requireActual('./support/narrowingGateFixture').FixtureSafeGuard }));
jest.mock('../src/gate/safetySession', () => ({ ...jest.requireActual('../src/gate/safetySession'), ...jest.requireActual('./support/safetyCheckpoint').savedSafetySession() }));
import { createElement, Fragment } from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import * as router from 'expo-router';
import LiveScreen from '../src/app/report/movement';
import Result from '../src/app/report/result';
import FeelRoute from '../src/app/report/feel';
import FollowUpRoute from '../src/app/report/followup';
import { narrow } from '../src/dev/narrowingStub';
import { discriminatorQuestions } from '../src/narrowing/bank';
import { answered } from '../src/questions/answer';
import type { BodySelection } from '../src/regions/types';
import { useSession } from '../src/store/session';
import { submitMovement, submitQuestion } from '../src/flow/live';
import { buildMovementResult } from '../src/movement/result';
import { setLanguage } from '../src/i18n';
import { en } from '../src/i18n/en';
import { chatUiEnabled, forceChatUiForTests } from '../src/chat/config';
import { SceneHostContext, useScene } from '../src/ui/scene';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockStage = jest.fn();
jest.mock('../src/components/movement/MovementStage', () => ({
  MovementStage: (props: Record<string, unknown>) => {
    mockStage(props);
    return null;
  },
}));
// The page frame needs the native safe-area module; a plain frame keeps the banner, the content and the footer.
jest.mock('../src/components/Screen', () => ({
  Screen: (props: { banner?: unknown; children?: unknown; footer?: unknown }) => require('react').createElement('Screen', {}, props.banner, props.children, props.footer),
}));
jest.mock('../src/dev/narrowingStub', () => {
  const actual = jest.requireActual('../src/dev/narrowingStub');
  return { ...actual, narrow: jest.fn(actual.narrow) };
});

const selection: BodySelection = { regionId: 'shoulder_right', subRegionId: 'top', point: { x: -0.17, y: 1.4, z: -0.03 }, hitStructure: null, layer: 'muscle' };
const narrowSpy = narrow as unknown as jest.Mock;
const realRunGate = useSession.getState().runGate;
const q = (id: string) => discriminatorQuestions().find((x) => x.questionId === id)!;

const textOf = (root: ReactTestInstance): string => {
  const out: string[] = [];
  const walk = (n: ReactTestInstance | string) => {
    if (typeof n === 'string') out.push(n);
    else if (n.props?.testID === 'streaming-text') out.push(String(n.props.accessibilityLabel)); // a streamed question: its whole text
    else n.children.forEach((c) => walk(c as ReactTestInstance | string));
  };
  walk(root);
  return out.join(' | ');
};
const button = (tree: ReturnType<typeof create>, label: string) =>
  tree.root.findAll((n: ReactTestInstance) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label)[0];
const yes = (id: string) => ({ questionId: id, type: 'yesno', value: true, state: 'answered' as const });
const no = (id: string) => ({ questionId: id, type: 'yesno', value: false, state: 'answered' as const });
const press = async (tree: ReturnType<typeof create>, label: string) => {
  const el = button(tree, label);
  if (!el) throw new Error(`no button "${label}" in: ${textOf(tree.root)}`);
  await act(async () => {
    el.props.onPress();
  });
};
/** The new chat shows what a route hands to the shared sheet; this draws it (the chat's message box sends a picked answer with sendDraft). */
const SheetNode = () => createElement(Fragment, null, useScene((s) => s.sheet?.node));
const send = () => act(async () => { useScene.getState().sendDraft(); });
/** After Pain the patient is asked where. These tests answer "I cannot point to it" (stored as unknown, never as "nowhere"). */
const answerWhere = async (tree: ReturnType<typeof create>, hosted: boolean) => {
  expect(textOf(tree.root)).toContain(en.movement.whereTap);
  await press(tree, en.movement.whereCant);
  if (hosted) await send();
};
/** The structure-type questions come first. These two answers make muscle or tendon lead, so the movements (or muscle questions) follow. */
const passStructure = async (tree: ReturnType<typeof create>) => {
  await press(tree, 'No'); // a sore spot on a bone?
  await press(tree, 'Yes'); // does it go higher with the other hand's help?
  narrowSpy.mockClear(); // two answers are enough for muscle or tendon to lead by the margin
};
/** Region mode asks the movements first. To test the muscle steps, make muscle or tendon lead before the screen opens. */
const seedMuscleLeads = () => {
  for (const id of ['Q_ST_BONE_POINT', 'Q_ST_TINGLE', 'Q_ST_NECK', 'Q_ST_NUMB']) submitQuestion(no(id)); // muscle or tendon leads, no muscle is favoured
  narrowSpy.mockClear();
};
const rendered: ReturnType<typeof create>[] = [];
afterEach(() => act(() => { for(const tree of rendered.splice(0)) tree.unmount(); }));
const render = (el: React.ReactElement) => {
  let tree!: ReturnType<typeof create>;
  act(() => {
    tree = create(el);
    rendered.push(tree);
  });
  return tree;
};

beforeEach(() => {
  setLanguage('en');
  useSession.setState({ runGate: realRunGate });
  useSession.getState().reset();
  useSession.getState().setSelection(selection);
  useSession.getState().setMode('region');
  useSession.setState({ gateVerdict: 'SAFE' });
  narrowSpy.mockClear();
  mockStage.mockClear();
});

describe('live screen: one idea at a time, tap to answer', () => {
  it('region mode starts with the animated movements: caution line, instruction, "I tried it" and "Skip"', () => {
    const tree = render(createElement(LiveScreen));
    const all = textOf(tree.root);
    expect(all).toContain('Raise your arm sideways');
    expect(all).toContain('Move only as far as comfortable. Stop if pain is sharp or severe.');
    expect(button(tree, 'I tried it')).toBeDefined();
    expect(button(tree, 'Skip')).toBeDefined();
    expect(all).not.toContain('Is there one small spot on a bone');
  });

  it('all six movements come first; then the structure-type questions; muscle questions only if muscle or tendon leads', async () => {
    const tree = render(createElement(LiveScreen));
    for (let i = 0; i < 6; i++) await press(tree, 'Skip'); // six movements, skipped
    expect(textOf(tree.root)).toContain('Is there one small spot on a bone that is very sore when you press it?');
    await press(tree, 'No');
    await press(tree, 'Yes');
    expect(useSession.getState().liveState?.muscleAllowed).toBe(true);
    expect(textOf(tree.root)).toContain('Is it worse when you lift your arm overhead?');
  });

  it('the route publishes the one shared stage (the 3D body lives in report/_layout) and collapses the sheet while the movement plays', () => {
    seedMuscleLeads();
    const tree = render(createElement(LiveScreen));
    const scene = useScene.getState();
    expect(scene.stage?.movement?.id).toBe('sideways_raise');
    expect(scene.stage?.paused).toBe(false);
    expect(scene.mode).toBe('moving'); // sheet at peek, instruction chip over the body
    expect(scene.instruction).toBe('Slowly lift your arm out to the side, then lower it.');
    expect(tree).toBeDefined();
  });

  it('refreshes provisional muscle highlights when the selected region changes before the first answer', () => {
    const tree = render(createElement(LiveScreen));
    const leftElbow: BodySelection = {
      regionId: 'elbow_left', subRegionId: 'front', point: { x: -0.35, y: 1.1, z: 0.02 }, hitStructure: null, layer: 'muscle',
    };
    act(() => useSession.getState().setSelection(leftElbow));
    const still = useScene.getState().stage?.still;
    expect(still?.tintNames.length).toBeGreaterThan(1);
    expect(still?.tintNames.some((name) => name.includes('Brachialis_musclel'))).toBe(true);
    expect(tree).toBeDefined();
  });

  it('"I tried it", then a chip: the answer is stored, the gate and narrowing run, and the next movement shows', async () => {
    seedMuscleLeads();
    const tree = render(createElement(LiveScreen));
    await press(tree, 'I tried it');
    expect(textOf(tree.root)).toContain('What did you feel?');
    await press(tree, 'No pain');
    const s = useSession.getState();
    expect(s.movementResults).toEqual([expect.objectContaining({ movementId: 'sideways_raise', state: 'answered', painful: false })]);
    expect(s.narrowingTrail).toHaveLength(5); // 4 structure answers (seeded) + 1 movement
    expect(narrowSpy).toHaveBeenCalledTimes(1);
    expect(textOf(tree.root)).toContain('Raise your arm forward');
  });

  it('"Not sure" and "Skip" are stored as unknown, never as "no pain", and also run the narrowing', async () => {
    seedMuscleLeads();
    const tree = render(createElement(LiveScreen));
    await press(tree, 'I tried it');
    await press(tree, 'Not sure');
    await press(tree, 'Skip'); // second movement, skipped without trying
    const r = useSession.getState().movementResults;
    expect(r.map((x) => [x.movementId, x.state])).toEqual([
      ['sideways_raise', 'unknown'],
      ['forward_raise', 'unknown'],
    ]);
    expect(r.every((x) => x.painful === false && x.weak === false && x.unableToDo === false)).toBe(true); // only because there is no answer
    expect(narrowSpy).toHaveBeenCalledTimes(2);
    expect(useSession.getState().narrowingTrail.slice(4).map((x) => x.answer)).toEqual(['unknown', 'unknown']);
  });

  it('pain, weak and could-not-do-it can be combined and are sent with "Next"', async () => {
    seedMuscleLeads();
    if (chatUiEnabled()) {
      // new chat: inside the shared sheet the picks go into the message box and Send saves them together
      const hostedTree = render(createElement(SceneHostContext.Provider, { value: true }, createElement(LiveScreen), createElement(SheetNode)));
      await press(hostedTree, 'I tried it');
      await send();
      await press(hostedTree, 'Pain');
      await press(hostedTree, 'Weak');
      expect(useSession.getState().movementResults).toHaveLength(0); // picked, not sent yet
      await send();
      expect(useSession.getState().movementResults).toHaveLength(0); // the movement answer is saved after "where"
      await answerWhere(hostedTree, true);
      expect(useSession.getState().movementResults[0]).toMatchObject({ painful: true, weak: true, unableToDo: false, state: 'answered' });
      return;
    }
    const tree = render(createElement(LiveScreen));
    await press(tree, 'I tried it');
    await press(tree, 'Pain');
    await press(tree, 'Weak');
    await press(tree, 'Next');
    await answerWhere(tree, false);
    expect(useSession.getState().movementResults[0]).toMatchObject({ painful: true, weak: true, unableToDo: false, state: 'answered' });
  });

  it('new chat in the shared sheet: every movement by pick + Send gives the same results as the old screen', async () => {
    const reset = () => {
      useSession.getState().reset();
      useSession.getState().setSelection(selection);
      useSession.getState().setMode('region');
      useSession.setState({ gateVerdict: 'SAFE' });
      useScene.setState({ sheet: null, draft: null, freeTexts: [] });
    };
    try {
      forceChatUiForTests(false);
      reset();
      const old = render(createElement(LiveScreen));
      for (let i = 0; i < 8 && button(old, 'I tried it'); i += 1) {
        await press(old, 'I tried it');
        await press(old, 'No pain');
      }
      const oldResults = useSession.getState().movementResults;
      expect(oldResults.length).toBeGreaterThan(2);
      forceChatUiForTests(true);
      reset();
      const fresh = render(createElement(SceneHostContext.Provider, { value: true }, createElement(LiveScreen), createElement(SheetNode)));
      for (let i = 0; i < 8 && button(fresh, 'I tried it'); i += 1) {
        await press(fresh, 'I tried it');
        await send();
        await press(fresh, 'No pain');
        expect(useScene.getState().draft?.label).toBe('No pain');
        const n = useSession.getState().movementResults.length;
        await send();
        expect(useSession.getState().movementResults.length).toBe(n + 1); // saved by Send, once
      }
      expect(useSession.getState().movementResults).toEqual(oldResults);
    } finally {
      forceChatUiForTests(null);
    }
  });

  it.each(['Yes', 'No', 'Not sure', 'Skip', 'mixed'])('walks every step in the shared sheet (pick + Send, answering %s) to the end, never stuck on a question', async (pattern) => {
    try {
      forceChatUiForTests(true);
      useSession.getState().reset();
      useSession.getState().setSelection(selection);
      useSession.getState().setMode('region');
      useSession.setState({ gateVerdict: 'SAFE' });
      useScene.setState({ sheet: null, draft: null, freeTexts: [] });
      const tree = render(createElement(SceneHostContext.Provider, { value: true }, createElement(LiveScreen), createElement(SheetNode)));
      const asked: string[] = [];
      const progress = () => useSession.getState().movementResults.length + useSession.getState().answers.length + useSession.getState().history.length;
      for (let i = 0; i < 80 && !button(tree, 'See result'); i += 1) {
        const before = progress();
        const shown = textOf(tree.root);
        asked.push(shown.slice(0, 90));
        if (button(tree, 'I tried it')) {
          await press(tree, 'I tried it');
          await send();
          await press(tree, i % 2 ? 'Pain' : 'No pain');
          await send();
          if (i % 2) await answerWhere(tree, true);
        } else {
          await press(tree, pattern === 'mixed' ? (['Yes', 'No', 'Not sure', 'Skip'][i % 4]) : pattern);
          await send();
        }
        if (progress() === before) throw new Error(`stuck at step ${i}: ${shown} || asked so far: ${asked.join(' // ')}`);
      }
      expect(button(tree, 'See result')).toBeDefined();
    } finally {
      forceChatUiForTests(null);
    }
  });

  it('stops early with "Thanks, that\'s enough to go on" and offers the result', async () => {
    seedMuscleLeads();
    const tree = render(createElement(LiveScreen));
    const move = async (chips: string[]) => {
      await press(tree, 'I tried it');
      for (const c of chips) await press(tree, c);
      // the old screen sent a picked feeling with Next; the new chat (outside the shared sheet) answers at once on the tap
      if (!chatUiEnabled() && chips.length && chips[0] !== 'No pain' && chips[0] !== 'Not sure') await press(tree, 'Next');
      if (chips.includes('Pain') && chatUiEnabled()) await answerWhere(tree, false);
    };
    await move(['Pain']); // sideways raise: deltoid and supraspinatus
    expect(useSession.getState().liveState?.provisional).toBe(true);
    expect(useSession.getState().liveState?.candidates.length).toBeGreaterThan(0); // highlighted after the first movement, not at the end
    await press(tree, 'Skip'); // forward raise skipped
    await move(['Pain']); // can position: supraspinatus
    const state = useSession.getState().liveState!;
    expect(state.status).toBe('enough');
    expect(textOf(tree.root)).toContain("Thanks, that's enough to go on");
    // the muscles are on the body (highlighted and labelled), not listed in the chat
    expect(useScene.getState().stage?.highlightIds.some((id) => /supraspinatus/i.test(id))).toBe(true);
    expect(button(tree, 'See result')).toBeDefined();
    expect(button(tree, 'I tried it')).toBeUndefined();
  });

  it('the stage is paused (hand at rest) on question steps and tints the current candidates', async () => {
    useSession.getState().setMode('exact');
    const tree = render(createElement(LiveScreen));
    const last = () => useScene.getState().stage as { paused: boolean; highlightIds: string[] };
    expect(last().paused).toBe(true);
    expect(textOf(tree.root)).toContain('Is there one small spot on a bone that is very sore when you press it?');
    await passStructure(tree);
    expect(textOf(tree.root)).toContain('Is it worse when you lift your arm overhead?');
    await press(tree, 'Yes');
    await press(tree, 'Yes'); // Q_DQ_ROTATE_OUT
    expect(last().highlightIds.length).toBeGreaterThan(0);
  });

  it('exact mode asks only questions; "Not sure" and "Skip" are unknown answers with a null value', async () => {
    useSession.getState().setMode('exact');
    const tree = render(createElement(LiveScreen));
    await passStructure(tree);
    await press(tree, 'Not sure');
    await press(tree, 'Skip');
    const a = useSession.getState().answers.filter((x) => x.questionId.startsWith('Q_DQ_'));
    expect(a).toEqual([
      expect.objectContaining({ questionId: 'Q_DQ_OVERHEAD', state: 'unknown', value: null }),
      expect.objectContaining({ questionId: 'Q_DQ_ROTATE_OUT', state: 'unknown', value: null }),
    ]);
    expect(useSession.getState().movementResults).toEqual([]);
  });

  it('a red flag stops the flow and goes to the doctor path as the existing code does', async () => {
    const replace = jest.spyOn(router.router, 'replace');
    useSession.setState({ runGate: jest.fn(() => 'RED_FLAG' as const) });
    const tree = render(createElement(LiveScreen));
    narrowSpy.mockClear(); // the first screen already seeded the candidates; an answer under a red flag must not narrow
    await press(tree, 'I tried it');
    await press(tree, 'No pain');
    expect(replace).toHaveBeenCalledWith('/report/urgent');
    expect(narrowSpy).not.toHaveBeenCalled();
    replace.mockRestore();
  });

  it('the old routes lead here and are still behind the gate', () => {
    for (const C of [FeelRoute, FollowUpRoute]) {
      expect(textOf(render(createElement(C)).root)).toBe('');
      const redirect = render(createElement(C)).root.findAll((n: ReactTestInstance) => (n.type as unknown) === 'Redirect')[0];
      expect(redirect.props.href).toBe('/report/movement');
    }
    useSession.setState({ gateVerdict: null });
    const blocked = render(createElement(FeelRoute)).root.findAll((n: ReactTestInstance) => (n.type as unknown) === 'Redirect')[0];
    expect(blocked.props.href).toBe('/report/danger');
  });
});

describe('result screen = the last live state', () => {
  const run = () => {
    for (const [id, v] of [['Q_ST_BONE_POINT', false], ['Q_ST_TINGLE', false], ['Q_ST_NECK', false], ['Q_ST_NUMB', false]] as const) submitQuestion({ questionId: id, type: 'yesno', value: v, state: 'answered' });
    submitMovement(buildMovementResult('sideways_raise', { kind: 'felt', pain: true, weak: false, couldNot: false }), 'pain');
    submitQuestion(answered(q('Q_DQ_OVERHEAD'), true));
    submitMovement(buildMovementResult('forward_raise', { kind: 'skip' }), 'skip');
  };

  it('shows exactly the candidates and why of the last live state, by name, with only the qualitative level word, without computing again', () => {
    run();
    const live = useSession.getState().liveState!;
    expect(live.candidates.length).toBeGreaterThan(0);
    narrowSpy.mockClear();
    const tree = render(createElement(Result));
    expect(narrowSpy).not.toHaveBeenCalled(); // no recomputation, so no drift
    const all = textOf(tree.root);
    const names = (id: string) => (jest.requireActual('../src/regions/regionMap') as typeof import('../src/regions/regionMap')).REGION_MAP.structures[id].name;
    for (const c of live.candidates) expect(all).toContain(names(c.muscleId));
    // Taha's decision, 2026-12-05: each structure card shows only the qualitative level word (High / Medium / Low), never the band name or a number
    expect(all).not.toMatch(/Moderate|Higher/);
    // listed by name, whatever the order of the match was
    const list = all.slice(all.indexOf('Structures that may be involved'));
    const alphabetical = live.candidates.map((c) => names(c.muscleId)).sort((a, b) => a.localeCompare(b));
    const shownAt = alphabetical.map((n) => list.indexOf(n));
    expect(shownAt).toEqual([...shownAt].sort((a, b) => a - b));
    expect(all).toContain('Matched: Raise your arm sideways');
    // the result tells the shared full-screen body (report/_layout) what to show
    const stage = useScene.getState().stage as unknown as { highlightIds: string[]; labelIds?: string[]; levels?: unknown; paused: boolean };
    expect(stage.highlightIds).toEqual(live.candidates.map((c) => c.muscleId));
    // Taha's decision, 2026-12-05: the body names each possible muscle with its level
    expect(stage.labelIds).toEqual(live.candidates.map((c) => c.muscleId));
    expect(stage.levels).toEqual(Object.fromEntries(live.candidates.map((c) => [c.muscleId, c.band])));
    expect(stage.paused).toBe(true);
  });

  it('keeps the demo caution line and the "Not a diagnosis" and "Estimate" chips; no percent, no rank, no digits in the list', () => {
    run();
    const tree = render(createElement(Result));
    const all = textOf(tree.root);
    expect(all).toContain('Move only as far as comfortable. Stop if pain is sharp or severe.');
    expect(all).toContain('Not a diagnosis');
    expect(all).toContain('Estimate');
    expect(all).toContain('Structures that may be involved');
    expect(all).not.toMatch(/%/);
    expect(all).not.toContain('match strength');
    const list = all.slice(all.indexOf('Structures that may be involved'));
    expect(list).not.toMatch(/\d/);
  });

  it('opened before the questions are finished it says the muscles are only possible so far; it does not claim a conclusion', () => {
    submitMovement(buildMovementResult('sideways_raise', { kind: 'skip' }), 'skip');
    const all = textOf(render(createElement(Result)).root);
    expect(useSession.getState().liveState?.provisional).toBe(true);
    expect(all).toContain('Possible so far');
    expect(all).not.toContain('may not be a muscle problem');
    expect(all).not.toContain('Matched:');
  });
});
