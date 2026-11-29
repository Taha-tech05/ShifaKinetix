// The live free-text handlers of basics and movement with the dev flags ON: propose, confirm, record. Draft, awaiting clinician review.
jest.mock('../src/chat/config', () => ({ ...jest.requireActual('../src/chat/config'), FREE_TEXT_COMPOSER: true, FREE_TEXT_ON_RED_FLAG: true }));
jest.mock('../src/gate/sessionEvaluator', () => ({
  evaluateStoredSessionGate: (answers: unknown[]) => jest.requireActual('../src/gate/stub').evaluateStub(answers),
}));
jest.mock('../src/flow/SafeGuard', () => ({ SafeGuard: jest.requireActual('./support/narrowingGateFixture').FixtureSafeGuard }));
jest.mock('../src/gate/safetySession', () => ({
  ...jest.requireActual('../src/gate/safetySession'),
  openSafetySession: async () => ({
    activeId: 'intake-1',
    checkpoint: async () => { const s = jest.requireActual('../src/store/session').useSession.getState(); return s.gateOutput ?? { verdict: s.gateVerdict, firedRules: [] }; },
  }),
}));
jest.mock('../src/components/movement/MovementStage', () => ({ MovementStage: () => null }));
jest.mock('../src/components/Screen', () => ({
  Screen: (props: { banner?: unknown; children?: unknown; footer?: unknown }) => require('react').createElement('Screen', {}, props.banner, props.children, props.footer),
}));
import { createElement, Fragment } from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import Basics from '../src/app/report/basics';
import LiveScreen from '../src/app/report/movement';
import { forceChatUiForTests } from '../src/chat/config';
import { confirmEntry, noneEntry, useWriteIn } from '../src/chat/live/writeInFlow';
import { submitQuestion } from '../src/flow/live';
import { useServer } from '../src/server/connection';
import { ApiClient } from '../src/storage/apiClient';
import { useSession } from '../src/store/session';
import { SceneHostContext, useScene } from '../src/ui/scene';
import { CONFIRM_RESPONSE, MATCH_RESPONSE, json } from './fixtures/careExamples';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SECRET = 'it hurts when i lift it quartz-zebra-55';
const selection = { regionId: 'shoulder_right', subRegionId: 'top', point: { x: -0.17, y: 1.4, z: -0.03 }, hitStructure: null, layer: 'muscle' } as const;
let calls: string[];
let reply: (url: string) => Response;
const connect = (connected = true) => useServer.setState(connected
  ? { status: 'connected', identity: { id: 'p1', role: 'patient' } as never, recentIntakeIds: ['intake-1'],
    api: new ApiClient('https://demo.example', 'tok', (async (url: string) => { calls.push(url); return reply(url); }) as unknown as typeof fetch, false, 200) }
  : { status: 'disconnected', identity: null, api: null, recentIntakeIds: [] });
const settle = async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0)); };
const chat = () => useScene.getState().sheet!.chat!;
const type = (text: string) => act(async () => { chat().onFreeText?.(text); await settle(); });
const entry = () => useWriteIn.getState().entries.at(-1)!;
const confirm = (optionId: string) => act(async () => { await confirmEntry(entry().id, optionId); });
const none = () => act(async () => { await noneEntry(entry().id); });
const SheetNode = () => createElement(Fragment, null, useScene((s) => s.sheet?.node));
const rendered: ReturnType<typeof create>[] = [];
const render = (el: React.ReactElement) => { let tree!: ReturnType<typeof create>; act(() => { tree = create(createElement(SceneHostContext.Provider, { value: true }, el, createElement(SheetNode))); rendered.push(tree); }); return tree; };
const button = (tree: ReturnType<typeof create>, label: string) => tree.root.findAll((n: ReactTestInstance) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label)[0];
const press = async (tree: ReturnType<typeof create>, label: string) => { await act(async () => { button(tree, label).props.onPress(); }); };
const send = () => act(async () => { useScene.getState().sendDraft(); });
const answerOf = (id: string) => useSession.getState().answers.find((a) => a.questionId === id);

beforeEach(() => {
  forceChatUiForTests(true);
  calls = [];
  reply = (url) => json(url.endsWith('/confirm') ? CONFIRM_RESPONSE : MATCH_RESPONSE);
  useWriteIn.getState().reset();
  useSession.getState().reset();
  useSession.getState().setSelection(selection);
  useSession.getState().setMode('region');
  useSession.setState({ gateVerdict: 'SAFE' });
  useScene.setState({ sheet: null, draft: null, freeTexts: [], processing: false });
  connect(true);
});
afterEach(() => { act(() => { for (const t of rendered.splice(0)) t.unmount(); }); forceChatUiForTests(null); connect(false); });

describe('basics', () => {
  beforeEach(() => { reply = (url) => json(url.endsWith('/confirm') ? { ...CONFIRM_RESPONSE, option_id: 'today' } : { ...MATCH_RESPONSE, option_id: 'today' }); });

  it('the proposal is shown and nothing is recorded; the confirm records the chip answer', async () => {
    render(createElement(Basics));
    expect(chat().question.id).toBe('Q_BASICS_WHEN');
    await type(SECRET);
    expect(entry().status).toBe('pending');
    expect(answerOf('Q_BASICS_WHEN')).toBeUndefined();
    expect(useScene.getState().freeTexts).toEqual([]);
    await confirm('today');
    expect(answerOf('Q_BASICS_WHEN')).toMatchObject({ state: 'answered', value: 'today' });
    expect(calls).toEqual(['https://demo.example/answers/match', 'https://demo.example/answers/match/1/confirm']);
  });

  it('"None of these" records unknown with a null value', async () => {
    render(createElement(Basics));
    await type(SECRET);
    await none();
    expect(answerOf('Q_BASICS_WHEN')).toMatchObject({ state: 'unknown', value: null });
  });

  it('a server error on match records nothing: the question stays open', async () => {
    reply = () => json({ detail: 'x' }, 500);
    render(createElement(Basics));
    await type(SECRET);
    expect(answerOf('Q_BASICS_WHEN')).toBeUndefined();
    expect(chat().question.id).toBe('Q_BASICS_WHEN');
    expect(entry().notice).toBe('care.matchFailed');
  });

  it('offline or not signed in as a patient: no network call, nothing recorded, a plain sentence', async () => {
    connect(false);
    render(createElement(Basics));
    await type(SECRET);
    expect(calls).toEqual([]);
    expect(answerOf('Q_BASICS_WHEN')).toBeUndefined();
    expect(chat().question.id).toBe('Q_BASICS_WHEN');
    expect(entry().notice).toBe('care.matchOffline');
  });

  it('the intake is not on the server yet: no network call, nothing recorded', async () => {
    useServer.setState({ recentIntakeIds: [] });
    render(createElement(Basics));
    await type(SECRET);
    expect(calls).toEqual([]);
    expect(answerOf('Q_BASICS_WHEN')).toBeUndefined();
    expect(chat().question.id).toBe('Q_BASICS_WHEN');
  });

  it('a chip tapped while the proposal waits wins: the late confirm does not overwrite it', async () => {
    const tree = render(createElement(Basics));
    await type(SECRET);
    await press(tree, 'Longer');
    await send();
    expect(answerOf('Q_BASICS_WHEN')).toMatchObject({ value: 'longer' });
    await confirm('today');
    expect(answerOf('Q_BASICS_WHEN')).toMatchObject({ value: 'longer' });
  });
});

describe('movement', () => {
  const toQuestion = async () => {
    for (const id of ['Q_ST_BONE_POINT', 'Q_ST_TINGLE', 'Q_ST_NECK', 'Q_ST_NUMB']) submitQuestion({ questionId: id, type: 'yesno', value: false, state: 'answered' });
    const tree = render(createElement(LiveScreen));
    for (let i = 0; i < 6; i += 1) { await press(tree, 'Skip'); await send(); }
    expect(chat().question.type).toBe('narrowing');
    return tree;
  };
  const trail = () => useSession.getState().narrowingTrail.map((x) => x.answer);

  it('a yes/no question: confirm records the chip answer; nothing before', async () => {
    reply = (url) => json(url.endsWith('/confirm') ? { ...CONFIRM_RESPONSE, option_id: 'yes' } : { ...MATCH_RESPONSE, option_id: 'yes' });
    await toQuestion();
    const before = trail().length;
    await type(SECRET);
    expect(entry().status).toBe('pending');
    expect(trail()).toHaveLength(before);
    await confirm('yes');
    expect(trail()).toHaveLength(before + 1);
    expect(trail().at(-1)).toBe('yes');
  });

  it('a yes/no question: decline records unknown, never no', async () => {
    await toQuestion();
    await type(SECRET);
    await none();
    expect(trail().at(-1)).toBe('unknown');
  });

  it('a yes/no question: server error and offline record nothing and keep the question open', async () => {
    await toQuestion();
    const before = trail().length; // the skips in the setup already left "unknown" entries: only the length shows a new one
    const open = chat().question.id;
    reply = () => json({ detail: 'x' }, 500);
    await type(SECRET);
    expect(trail()).toHaveLength(before);
    connect(false);
    await type(SECRET);
    expect(trail()).toHaveLength(before);
    expect(chat().question.id).toBe(open);
  });

  it('what you felt in a movement takes several answers: the words are never sent and the step stays open', async () => {
    const tree = render(createElement(LiveScreen));
    await press(tree, 'I tried it');
    await send();
    expect(chat().question.id.endsWith(':feel')).toBe(true);
    const open = chat().question.id;
    await type(SECRET);
    expect(calls).toEqual([]);
    expect(useSession.getState().movementResults).toEqual([]);
    expect(chat().question.id).toBe(open);
    expect(entry().notice).toBe('care.matchNotForThis');
  });
});
