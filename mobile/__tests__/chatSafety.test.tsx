import { createElement, Fragment } from 'react';
import { act, create } from 'react-test-renderer';
import { router } from 'expo-router';
import { SafetyQuestionnaire } from '../src/gate/SafetyQuestionnaire';
import { openSafetySession, SafetySession } from '../src/gate/safetySession';
import { questions, SafetyAnswer } from '../src/gate/evaluate';
import type { IntakeStore } from '../src/storage/intakeStore';
import { useSession } from '../src/store/session';
import { forceChatUiForTests } from '../src/chat/config';
import { SceneHostContext, useScene } from '../src/ui/scene';

jest.mock('expo-crypto', () => ({ randomUUID: () => 'fictional-intake' }));
jest.mock('../src/gate/safetySession', () => ({ ...jest.requireActual('../src/gate/safetySession'), openSafetySession: jest.fn() }));
jest.mock('../src/components/Screen', () => ({ Screen: ({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) => <>{children}{footer}</> }));
jest.mock('react-native', () => ({ ...jest.requireActual('./support/react-native'), TextInput: 'TextInput' }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The red-flag questionnaire drawn by the new chat UI must save EXACTLY what the old screen saved, for the same taps.
// Same real questionnaire, coordinator, gate and store as safetyQuestionnaire.test.tsx; only IO and navigation are replaced.
let session: SafetySession;
let tree: ReturnType<typeof create>;
let saved: Map<string, SafetyAnswer>;
const wording = (id: string) => questions.find((q) => q.questionId === id)!.wording;
const text = () => JSON.stringify(tree.toJSON());
const labels = () => tree.root.findAll((n) => (n.type as unknown) === 'Pressable').map((b) => b.props.accessibilityLabel as string);

function setup() {
  useSession.getState().reset();
  useSession.getState().setMode('region');
  useSession.getState().setSelection({ regionId: 'shoulder_right', subRegionId: 'front', point: { x: 0, y: 1, z: 0 }, layer: 'muscle', hitStructure: null });
  useSession.getState().recordAnswer({ questionId: 'Q_BASICS_HOW', type: 'chooseone', value: 'slowly', state: 'answered' });
  saved = new Map<string, SafetyAnswer>();
  session = new SafetySession({
    createIntake: async () => { saved.clear(); },
    cachedQuestions: async () => questions,
    answers: async () => [...saved.values()],
    saveAnswer: async (_id: string, answer: SafetyAnswer) => { saved.set(answer.questionId, answer); },
    saveContext: async () => undefined,
  } as unknown as IntakeStore);
  jest.mocked(openSafetySession).mockResolvedValue(session);
  jest.spyOn(router, 'replace').mockImplementation(() => undefined);
}
function teardown() {
  if (tree) act(() => tree.unmount());
  session.dispose();
  jest.restoreAllMocks();
}
async function press(label: string) {
  const button = tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label)[0];
  expect(button).toBeDefined();
  expect(button.props.disabled).toBe(false);
  await act(async () => { button.props.onPress(); });
}
async function start() {
  await act(async () => { tree = create(<SafetyQuestionnaire />); });
  await press('Start new safety check');
}
async function answer(id: string, label: string) {
  expect(text()).toContain(wording(id)); // red-flag questions are never streamed: the fixed wording is there at once
  if (questions.find((q) => q.questionId === id)!.type === 'number') {
    await act(async () => { tree.root.findByType('TextInput' as never).props.onChangeText(label); });
    await press('Save answer');
  } else await press(label);
}

/** Runs one path with the old or the new UI and returns what was saved, in order. */
async function run(chatUi: boolean, path: [string, string][]) {
  forceChatUiForTests(chatUi);
  setup();
  await start();
  for (const [id, label] of path) await answer(id, label);
  const out = [...saved.values()];
  teardown();
  return out;
}

afterEach(() => forceChatUiForTests(null));

// What the real app does: the questionnaire hands its question to the shared sheet; a tapped chip is only PICKED (it shows in the message box)
// and Send saves it.
const SheetNode = () => createElement(Fragment, null, useScene((s) => s.sheet?.node));
async function send() {
  await act(async () => { useScene.getState().sendDraft(); });
  await act(async () => {}); // let the save and the next question settle
}
async function runInSheet(path: [string, string][], opts: { check?: () => void } = {}) {
  forceChatUiForTests(true);
  setup();
  useScene.setState({ sheet: null, draft: null, freeTexts: [] });
  await act(async () => { tree = create(<SceneHostContext.Provider value><SafetyQuestionnaire /><SheetNode /></SceneHostContext.Provider>); });
  await press('Start new safety check');
  for (const [id, label] of path) {
    expect(text()).toContain(wording(id));
    opts.check?.();
    if (questions.find((q) => q.questionId === id)!.type === 'number') {
      await act(async () => { tree.root.findByType('TextInput' as never).props.onChangeText(label); });
      await press('Save answer');
    } else {
      const before = saved.size;
      await press(label); // pick
      expect(saved.size).toBe(before); // picked, not saved
      expect(useScene.getState().draft?.questionId).toBe(id);
      await send();
    }
  }
  const out = [...saved.values()];
  teardown();
  return out;
}

const LOW_RISK: [string, string][] = [['chest', 'No'], ['breathing', 'No'], ['unable', 'No'], ['sensation', 'No'], ['inflammation', 'No'], ['illness', 'No'], ['pain_score', '3']];

describe('red-flag questionnaire in the shared sheet (pick, then Send)', () => {
  it('the whole low-risk path saves exactly what the old screen saved, one pick and one Send per question', async () => {
    const old = await run(false, LOW_RISK);
    const fresh = await runInSheet(LOW_RISK, { check: () => { expect(labels()).not.toContain('Skip'); expect(useScene.getState().draft).toBeNull(); } });
    expect(old.length).toBeGreaterThan(5);
    expect(fresh).toEqual(old);
  });

  it('Not sure on an emergency question twice (pick + Send each time): the explanation first, then unknown, never false', async () => {
    forceChatUiForTests(true);
    setup();
    useScene.setState({ sheet: null, draft: null, freeTexts: [] });
    await act(async () => { tree = create(<SceneHostContext.Provider value><SafetyQuestionnaire /><SheetNode /></SceneHostContext.Provider>); });
    await press('Start new safety check');
    await press('Not sure');
    await send();
    expect(saved.size).toBe(0); // the explanation shows first
    expect(text()).toContain('If you still cannot tell');
    await press('Not sure');
    await send();
    expect([...saved.values()][0]).toMatchObject({ questionId: 'chest', value: null, state: 'unknown' });
    teardown();
  });

  it('picking and un-picking saves nothing; a new question starts with an empty message box', async () => {
    forceChatUiForTests(true);
    setup();
    useScene.setState({ sheet: null, draft: null, freeTexts: [] });
    await act(async () => { tree = create(<SceneHostContext.Provider value><SafetyQuestionnaire /><SheetNode /></SceneHostContext.Provider>); });
    await press('Start new safety check');
    await press('Yes');
    expect(useScene.getState().draft?.label).toBe('Yes');
    await press('Yes');
    expect(useScene.getState().draft).toBeNull();
    expect(saved.size).toBe(0);
    await press('No');
    await send();
    expect(saved.get('chest')).toMatchObject({ value: false });
    expect(useScene.getState().draft).toBeNull(); // the next question starts clean
    teardown();
  });
});

describe('red-flag questionnaire: the new chat saves what the old screen saved', () => {
  it('a low-risk path of yes/no and a number: identical saved answers', async () => {
    const old = await run(false, LOW_RISK);
    const fresh = await run(true, LOW_RISK);
    expect(old.length).toBeGreaterThan(5);
    expect(fresh).toEqual(old);
  });

  it('a Yes on an emergency question: identical', async () => {
    const old = await run(false, [['chest', 'Yes']]);
    const fresh = await run(true, [['chest', 'Yes']]);
    expect(fresh).toEqual(old);
    expect(old[0]).toMatchObject({ questionId: 'chest', value: true, state: 'answered' });
  });

  it('Not sure on a hard-stop question twice (explanation first, then saved): identical, saved as unknown, never false', async () => {
    const path = async (chatUi: boolean) => {
      forceChatUiForTests(chatUi);
      setup();
      await start();
      expect(text()).toContain(wording('chest'));
      await press('Not sure'); // first: only the explanation shows
      expect(saved.size).toBe(0);
      await press('Not sure'); // second: saved
      const out = [...saved.values()];
      teardown();
      return out;
    };
    const old = await path(false);
    const fresh = await path(true);
    expect(fresh).toEqual(old);
    expect(old[0]).toMatchObject({ questionId: 'chest', value: null, state: 'unknown' });
    expect(old[0].value).not.toBe(false);
  });

  it('a numeric question answered with Not sure: identical unknown answer', async () => {
    const path = async (chatUi: boolean) => {
      forceChatUiForTests(chatUi);
      setup();
      await start();
      for (const [id, label] of LOW_RISK.slice(0, -1)) await answer(id, label);
      expect(text()).toContain(wording('pain_score'));
      await press('Not sure');
      const out = [...saved.values()].filter((a) => a.questionId === 'pain_score');
      teardown();
      return out;
    };
    const old = await path(false);
    const fresh = await path(true);
    expect(fresh).toEqual(old);
    expect(old[0]).toMatchObject({ value: null, state: 'unknown' });
  });

  it('no red-flag question ever shows Skip; the draft label stays, the source and already-answered lines are gone', async () => {
    forceChatUiForTests(true);
    setup();
    await start();
    for (const [id, label] of LOW_RISK) {
      expect(labels()).not.toContain('Skip');
      expect(text()).toContain('draft, awaiting clinician review');
      expect(text()).not.toContain('Source:'); // the new chat shows no source line
      expect(text()).not.toContain('Already answered earlier');
      await answer(id, label);
    }
    teardown();
  });

  it('the old screen is unchanged with the flag off', async () => {
    forceChatUiForTests(false);
    setup();
    await start();
    expect(text()).toContain(wording('chest'));
    expect(labels()).toEqual(expect.arrayContaining(['Yes', 'No', 'Not sure']));
    expect(text()).not.toContain('person');
    teardown();
  });
});
