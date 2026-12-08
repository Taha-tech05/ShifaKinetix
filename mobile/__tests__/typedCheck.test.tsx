// TA-5: why typed words could not be checked, and typing switched off when the app already knows. The real SceneHost with the real safety
// questions (the only questions the server's matcher can take), dev flags ON. Draft, awaiting clinician review.
jest.mock('../src/chat/config', () => ({ ...jest.requireActual('../src/chat/config'), FREE_TEXT_COMPOSER: true, FREE_TEXT_ON_RED_FLAG: true }));
// the screen saves through session.save: recorded here, and put in the app store like the real session does
const mockSaved: { questionId: string; value: unknown; state: string }[] = [];
jest.mock('../src/gate/safetySession', () => ({
  ...jest.requireActual('../src/gate/safetySession'),
  openSafetySession: async () => ({
    activeId: 'intake-1',
    checkpoint: async () => ({ verdict: 'CLARIFY', firedRules: [] }),
    save: async (answer: { questionId: string; value: unknown; state: string }) => {
      mockSaved.push(answer);
      require('../src/store/session').useSession.getState().recordAnswer(answer);
      return { verdict: 'CLARIFY', firedRules: [] };
    },
  }),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'intake-1' }));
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

import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import { careError } from '../src/care/careError';
import { SafetyQuestionnaire } from '../src/gate/SafetyQuestionnaire';
import { questions } from '../src/gate/evaluate';
import { forceChatUiForTests } from '../src/chat/config';
import { NOT_USED_NOTICES, isUnreachable, useWriteIn } from '../src/chat/live/writeInFlow';
import { RECHECK_MS } from '../src/chat/live/useTypedCheck';
import { setLanguage, t } from '../src/i18n';
import type { Language, TKey } from '../src/i18n';
import { useServer } from '../src/server/connection';
import { ApiClient, ApiError } from '../src/storage/apiClient';
import { useSession } from '../src/store/session';
import { SceneHostContext, useScene } from '../src/ui/scene';
import { SceneHost } from '../src/ui/SceneHost';
import { MATCH_RESPONSE, json } from './fixtures/careExamples';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FIRST = questions[0].questionId;
const SECRET = 'it hurts when i lift it quartz-zebra-55';
const selection = { regionId: 'shoulder_right', subRegionId: 'top', point: { x: -0.17, y: 1.4, z: -0.03 }, hitStructure: null, layer: 'muscle' } as const;
let calls: string[];
let reply: (url: string) => Response;
const client = () => new ApiClient('https://demo.example', 'tok', (async (url: string) => { calls.push(url); return reply(url); }) as unknown as typeof fetch, false, 200);
const connected = (recentIntakeIds = ['intake-1']) =>
  useServer.setState({ status: 'connected', identity: { id: 'p1', role: 'patient' } as never, recentIntakeIds, api: client() });
const disconnected = () => useServer.setState({ status: 'disconnected', identity: null, api: null, recentIntakeIds: [] });

type Tree = ReturnType<typeof create>;
let tree: Tree;
let health: jest.SpyInstance;
const flush = () => act(async () => { await jest.advanceTimersByTimeAsync(1000); });
const input = () => tree.root.findByType('TextInput' as never);
const shown = () => JSON.stringify(tree.toJSON());
const pressables = () => tree.root.findAll((n: ReactTestInstance) => (n.type as unknown) === 'Pressable');
const press = (label: string) => act(async () => { pressables().find((x) => x.props.accessibilityLabel === label)!.props.onPress(); });
const typeAndSend = async (text: string) => {
  await act(async () => { input().props.onChangeText(text); });
  await press(t('chat.send'));
  await flush();
};
const BLOCKS: TKey[] = ['care.typedOffNotConnected', 'care.typedOffNoRecord', 'care.typedOffUnreachable'];

async function mount() {
  await act(async () => {
    tree = create(<SceneHostContext.Provider value><SceneHost leaf="danger" /><SafetyQuestionnaire /></SceneHostContext.Provider>);
  });
  const root = tree.root.findAll((n) => typeof n.props?.onLayout === 'function' && n.props?.pointerEvents === 'box-none')[0];
  await act(async () => { root.props.onLayout({ nativeEvent: { layout: { width: 400, height: 800, x: 0, y: 0 } } }); });
  await flush();
}

beforeEach(() => {
  jest.useFakeTimers();
  forceChatUiForTests(true);
  calls = [];
  mockSaved.length = 0;
  reply = () => json(MATCH_RESPONSE);
  health = jest.spyOn(ApiClient, 'health').mockRejectedValue(new TypeError('Network request failed'));
  useWriteIn.getState().reset();
  useSession.getState().reset();
  useSession.getState().setSelection(selection);
  useScene.setState({ sheet: null, draft: null, freeTexts: [], processing: false, demoDismissed: true });
});
afterEach(() => {
  act(() => tree.unmount());
  health.mockRestore();
  forceChatUiForTests(null);
  disconnected();
  setLanguage('en');
  jest.useRealTimers();
});

it('offline from the start: typing is off with no reason line, and the buttons still answer', async () => {
  disconnected();
  await mount();
  expect(input().props.editable).toBe(false);
  expect(shown()).not.toContain(t('care.typedOffNotConnected')); // the reason line is not shown (Taha, 2026-12-08); typing stays off
  await press('No');
  await press(t('chat.send'));
  await flush();
  expect(mockSaved).toEqual([expect.objectContaining({ questionId: FIRST, value: false, state: 'answered' })]);
  expect(calls).toEqual([]);
});

it('connected but the server has no record of this assessment: typing is off', async () => {
  connected([]);
  await mount();
  expect(input().props.editable).toBe(false);
  expect(shown()).not.toContain(t('care.typedOffNoRecord'));
  expect(calls).toEqual([]);
});

it('another assessment was uploaded but not this one: typing is off', async () => {
  connected(['some-other-intake']);
  await mount();
  expect(input().props.editable).toBe(false);
  expect(shown()).not.toContain(t('care.typedOffNoRecord'));
});

it('losing the connection mid-question says the words were not checked, turns typing off, and it returns after /health answers', async () => {
  connected();
  await mount();
  expect(input().props.editable).toBe(true);
  for (const key of BLOCKS) expect(shown()).not.toContain(t(key));
  reply = () => { throw new TypeError('Network request failed'); };
  await typeAndSend(SECRET);
  expect(useWriteIn.getState().entries.at(-1)!.notice).toBe('care.matchUnreachable');
  expect(shown()).toContain(`${t('care.matchUnreachable')} ${t('care.matchNext')}`);
  // the matcher could not run: nothing is saved and the question stays open
  expect(mockSaved).toEqual([]);
  expect(useSession.getState().answers).toEqual([]);
  expect(input().props.editable).toBe(false);
  expect(shown()).not.toContain(t('care.typedOffUnreachable'));

  // the same question is still open for a tap
  await press('No');
  await press(t('chat.send'));
  await flush();
  expect(useSession.getState().answers.find((a) => a.questionId === FIRST)).toMatchObject({ value: false, state: 'answered' });

  await act(async () => { await jest.advanceTimersByTimeAsync(RECHECK_MS); });
  expect(health).toHaveBeenCalled();
  expect(input().props.editable).toBe(false); // still down
  health.mockResolvedValue(undefined);
  await act(async () => { await jest.advanceTimersByTimeAsync(RECHECK_MS); });
  await flush();
  expect(input().props.editable).toBe(true);
  expect(shown()).not.toContain(t('care.typedOffUnreachable'));
  expect(JSON.stringify(health.mock.calls)).not.toContain('zebra');
});

it('a server refusal is not called a connection problem and does not turn typing off', async () => {
  connected();
  await mount();
  reply = () => json({ detail: 'x' }, 500);
  await typeAndSend(SECRET);
  expect(useWriteIn.getState().entries.at(-1)!.notice).toBe('care.matchFailed');
  expect(useWriteIn.getState().unreachable).toBeNull();
  expect(health).not.toHaveBeenCalled();
});

it('only a failure with no answer from the server counts as unreachable', () => {
  expect(isUnreachable(careError(new TypeError('Network request failed')))).toBe(true);
  expect(isUnreachable(careError(Object.assign(new Error('Aborted'), { name: 'AbortError' })))).toBe(true);
  expect(isUnreachable(careError(new ApiError('refused', 500, null)))).toBe(false);
  expect(isUnreachable(careError(new Error('Your server session has expired. Sign in again.')))).toBe(false);
  expect(isUnreachable(careError(new Error('This account is not allowed to access this assessment.')))).toBe(false);
});

it.each<Language>(['en', 'ur', 'roman'])('%s: every "not checked" message names Rescue 1122, and each reason is its own sentence', async (lang) => {
  setLanguage(lang);
  disconnected();
  await mount();
  expect(t('care.matchNext')).toContain('1122');
  for (const key of BLOCKS) expect(t(key)).toContain('1122');
  const all = [...BLOCKS, ...NOT_USED_NOTICES].map((key) => t(key));
  expect(new Set(all).size).toBe(all.length);
  expect(input().props.editable).toBe(false);
});
