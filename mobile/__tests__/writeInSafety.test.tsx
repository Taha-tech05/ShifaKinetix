// The red-flag question's free-text handler (src/gate/SafetyQuestionnaire.tsx) in the demo configuration. Draft, awaiting clinician review.
jest.mock('../src/chat/config', () => ({ ...jest.requireActual('../src/chat/config'), FREE_TEXT_COMPOSER: true, FREE_TEXT_ON_RED_FLAG: true }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'fictional-intake' }));
jest.mock('../src/gate/safetySession', () => ({ ...jest.requireActual('../src/gate/safetySession'), openSafetySession: jest.fn() }));
jest.mock('../src/components/Screen', () => ({ Screen: ({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) => <>{children}{footer}</> }));
jest.mock('react-native', () => ({ ...jest.requireActual('./support/react-native'), TextInput: 'TextInput' }));
import { router } from 'expo-router';
import { Fragment, createElement } from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import { forceChatUiForTests } from '../src/chat/config';
import { confirmEntry, noneEntry, useWriteIn } from '../src/chat/live/writeInFlow';
import { SafetyQuestionnaire } from '../src/gate/SafetyQuestionnaire';
import { questions } from '../src/gate/evaluate';
import type { SafetyAnswer } from '../src/gate/evaluate';
import { SafetySession, openSafetySession } from '../src/gate/safetySession';
import { useServer } from '../src/server/connection';
import { ApiClient } from '../src/storage/apiClient';
import type { IntakeStore } from '../src/storage/intakeStore';
import { useSession } from '../src/store/session';
import { SceneHostContext, useScene } from '../src/ui/scene';
import { CONFIRM_RESPONSE, MATCH_RESPONSE, json } from './fixtures/careExamples';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SECRET = 'my chest feels tight quartz-zebra-55';
let session: SafetySession;
let tree: ReturnType<typeof create>;
let saved: Map<string, SafetyAnswer>;
let calls: string[];
let reply: (url: string) => Response;
const SheetNode = () => createElement(Fragment, null, useScene((s) => s.sheet?.node));
const settle = async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0)); };
const chat = () => useScene.getState().sheet!.chat!;
const entry = () => useWriteIn.getState().entries.at(-1)!;
const type = (text: string) => act(async () => { chat().onFreeText?.(text); await settle(); });
const press = async (label: string) => {
  const b = tree.root.findAll((n: ReactTestInstance) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label)[0];
  await act(async () => { b.props.onPress(); });
};
const connect = (on = true) => useServer.setState(on
  ? { status: 'connected', identity: { id: 'p1', role: 'patient' } as never, recentIntakeIds: ['fictional-intake'],
    api: new ApiClient('https://demo.example', 'tok', (async (url: string) => { calls.push(url); return reply(url); }) as unknown as typeof fetch, false, 200) }
  : { status: 'disconnected', identity: null, api: null, recentIntakeIds: [] });

beforeEach(async () => {
  forceChatUiForTests(true);
  calls = [];
  reply = (url) => json(url.endsWith('/confirm') ? { ...CONFIRM_RESPONSE, option_id: 'no' } : MATCH_RESPONSE);
  useWriteIn.getState().reset();
  useSession.getState().reset();
  useSession.getState().setMode('region');
  useSession.getState().setSelection({ regionId: 'shoulder_right', subRegionId: 'front', point: { x: 0, y: 1, z: 0 }, layer: 'muscle', hitStructure: null });
  useSession.getState().recordAnswer({ questionId: 'Q_BASICS_HOW', type: 'chooseone', value: 'slowly', state: 'answered' });
  useScene.setState({ sheet: null, draft: null, freeTexts: [], processing: false });
  saved = new Map();
  session = new SafetySession({
    createIntake: async () => { saved.clear(); },
    cachedQuestions: async () => questions,
    answers: async () => [...saved.values()],
    saveAnswer: async (_id: string, a: SafetyAnswer) => { saved.set(a.questionId, a); },
    saveContext: async () => undefined,
  } as unknown as IntakeStore);
  jest.mocked(openSafetySession).mockResolvedValue(session);
  connect(true);
  await act(async () => { tree = create(createElement(SceneHostContext.Provider, { value: true }, createElement(SafetyQuestionnaire), createElement(SheetNode))); });
  await press('Start new safety check');
});
afterEach(() => { act(() => tree.unmount()); session.dispose(); forceChatUiForTests(null); connect(false); });

it('a red-flag question allows typed text only with safety checks, shows no Skip, and keeps Not sure', () => {
  expect(chat().question.type).toBe('red_flag');
  expect(chat().question.allow_free_text).toBe(true);
  expect(chat().question.allow_skip).toBe(false);
  expect(chat().question.allow_not_sure).not.toBe(false);
  const labels = tree.root.findAll((n) => (n.type as unknown) === 'Pressable').map((n) => n.props.accessibilityLabel);
  expect(labels).not.toContain('Skip');
  expect(labels).toContain('Not sure');
});

it('the proposal answers nothing; only the confirm saves the chip answer, through the same save path', async () => {
  const id = chat().question.id;
  await type(SECRET);
  expect(entry().status).toBe('pending');
  expect(saved.size).toBe(0);
  await act(async () => { await confirmEntry(entry().id, 'no'); });
  await settle();
  expect(saved.get(id)).toMatchObject({ value: false, state: 'answered' });
  expect(calls).toEqual(['https://demo.example/answers/match', 'https://demo.example/answers/match/1/confirm']);
});

const stillOpen = (id: string) => {
  expect(saved.size).toBe(0);
  expect(chat().question.id).toBe(id);
};

const notNo = (id: string) => {
  // Not sure on a hard-stop question first explains itself; either way the answer is never a "no" and never answered
  expect(saved.get(id)?.value ?? null).toBeNull();
  expect(saved.get(id)?.state ?? 'unknown').toBe('unknown');
};

it('"None of these" tells the server and takes the Not sure path, never "no"', async () => {
  const id = chat().question.id;
  await type(SECRET);
  await act(async () => { await noneEntry(entry().id); });
  await settle();
  expect(calls).toHaveLength(2);
  expect(entry().notice).toBe('care.matchDeclined');
  notNo(id);
});

it('a server error saves nothing, keeps the same question open and tells the patient', async () => {
  const id = chat().question.id;
  reply = () => json({ detail: 'x' }, 500);
  await type(SECRET);
  expect(entry().notice).toBe('care.matchFailed');
  stillOpen(id);
});

it('offline (not signed in as a patient) sends nothing, saves nothing and keeps the question open; a tap still answers it', async () => {
  const id = chat().question.id;
  connect(false);
  await type(SECRET);
  expect(calls).toEqual([]);
  expect(entry().notice).toBe('care.matchOffline');
  stillOpen(id);
  await press('No');
  await act(async () => { useScene.getState().sendDraft(); await settle(); });
  expect(saved.get(id)).toMatchObject({ value: false, state: 'answered' });
});

it('a danger hit is never an answer; the fixed question the server opened is asked next as a normal question', async () => {
  const other = questions.find((q) => q.questionId !== chat().question.id)!.questionId;
  const push = jest.spyOn(router, 'push');
  reply = () => json({ ...MATCH_RESPONSE, option_id: 'yes', red_flag_hit: true, escalated: true, opened_question_ids: [other] });
  await type(SECRET);
  expect(entry().status).toBe('escalation');
  expect(saved.size).toBe(0);
  expect(push).toHaveBeenCalledWith({ pathname: '/report/danger', params: { review: other } });
  push.mockRestore();
});
