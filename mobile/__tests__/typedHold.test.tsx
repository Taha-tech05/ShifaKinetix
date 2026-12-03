// A danger phrase in typed words: checked on the phone first, it holds the fixed question, blocks the screens that need SAFE,
// answers nothing, and is never released by the app itself. Real phrase list. Fictional words.
const mockSession = { activeId: 'intake-1' as string | null, checkpoint: jest.fn(async () => ({ verdict: 'SAFE', firedRules: [] })) };
jest.mock('../src/gate/safetySession', () => ({ openSafetySession: async () => mockSession, safetyFingerprint: () => 'f' }));
jest.mock('expo-router', () => ({ Redirect: (p: { href: string }) => require('react').createElement('Redirect', { href: p.href }), router: { push: jest.fn() } }));
const mockLog = jest.fn(async (..._a: unknown[]) => undefined);
jest.mock('../src/storage/nativeStore', () => ({ openIntakeStore: async () => ({ logTypedHold: mockLog, storedRegion: async () => 'shoulder' }) }));
jest.mock('../src/care/phoneAssessment', () => ({ openAssessmentId: async () => 'intake-1', savedIntakeRegion: async () => 'shoulder' }));
jest.mock('expo-crypto', () => ({ digestStringAsync: async () => 'hashed', CryptoDigestAlgorithm: { SHA256: 'SHA-256' } }));

import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import phrases from '../../shared/red_flag_phrases.json';
import { startWriteIn, useWriteIn } from '../src/chat/live/writeInFlow';
import type { ChatQuestion } from '../src/chat/types';
import { clearHolds, releaseHold, UNMAPPED, useHolds } from '../src/description/holds';
import { screenTyped } from '../src/description/screenTyped';
import { SafeGuard } from '../src/flow/SafeGuard';
import { clearServerStops, recordServerGate } from '../src/server/serverStop';
import { useSession } from '../src/store/session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const entry = (phrases as unknown as { entries: { questionId: string; lang: string; phrases: string[] }[] }).entries
  .find((e) => e.questionId === 'unable' && e.lang === 'en')!;
const DANGER = entry.phrases[0];
const held = () => useHolds.getState().holds['intake-1'] ?? [];
const wait = () => new Promise((r) => setTimeout(r, 10));

beforeEach(() => {
  clearHolds(); clearServerStops(); mockLog.mockClear(); useWriteIn.getState().reset();
  useSession.getState().reset(); useSession.setState({ gateVerdict: 'SAFE' });
});

test('a danger phrase holds its fixed question at once, answers nothing, and the log never gets the words', async () => {
  const answers = useSession.getState().answers;
  expect(screenTyped('intake-1', 'shoulder_right', `well ${DANGER} today`)).toEqual({ checked: true, opened: ['unable'], unmapped: false });
  expect(held()).toEqual(['unable']); // before anything was awaited
  expect(useSession.getState().answers).toBe(answers);
  await wait();
  expect(mockLog).toHaveBeenCalledWith('intake-1', ['unable'], 'hashed', `well ${DANGER} today`.length);
  expect(JSON.stringify(mockLog.mock.calls)).not.toContain(DANGER);
});

test('ordinary words hold nothing; an unchecked area is "not checked", never "no danger"', () => {
  expect(screenTyped('intake-1', 'shoulder_right', 'it is a bit sore')).toEqual({ checked: true, opened: [], unmapped: false });
  expect(screenTyped('intake-1', 'ankle_left', DANGER)).toEqual({ checked: false, opened: [], unmapped: false });
  expect(held()).toEqual([]);
});

test('an unmapped hold cannot be released', () => {
  useHolds.setState({ holds: { 'intake-1': [UNMAPPED] } });
  releaseHold('intake-1', UNMAPPED);
  expect(held()).toEqual([UNMAPPED]);
});

describe('the screens that need SAFE', () => {
  let tree: ReturnType<typeof create>;
  const shown = () => JSON.stringify(tree.toJSON());
  const mount = async () => { await act(async () => { tree = create(<SafeGuard><Text>advice</Text></SafeGuard>); }); await act(async () => { await wait(); }); };
  afterEach(() => act(() => tree.unmount()));

  test('a hold sends the patient to its question, also after leaving and coming back, until it is released', async () => {
    await mount();
    expect(shown()).toContain('advice');
    await act(async () => { screenTyped('intake-1', 'shoulder_right', DANGER); });
    expect(shown()).not.toContain('advice');
    expect(shown()).toContain('/report/danger?review=unable');
    act(() => tree.unmount());
    await mount(); // Back, then forward again
    expect(shown()).not.toContain('advice');
    await act(async () => { releaseHold('intake-1', 'unable'); });
    expect(shown()).toContain('advice');
  });

  test('an unmapped hit shows "see a doctor now"', async () => {
    useHolds.setState({ holds: { 'intake-1': [UNMAPPED, 'unable'] } });
    await mount();
    expect(shown()).toContain('/report/urgent');
  });

  test('a server red flag wins over a held question, and another assessment is not blocked', async () => {
    useHolds.setState({ holds: { 'intake-1': ['unable'] } });
    recordServerGate('intake-1', { verdict: 'RED_FLAG' }, true);
    await mount();
    expect(shown()).toContain('/report/urgent');
    act(() => tree.unmount());
    clearServerStops();
    useHolds.setState({ holds: { 'some-other': ['unable'] } });
    await mount();
    expect(shown()).toContain('advice');
  });
});

describe('typed under a question', () => {
  const question = (id: string) => ({ id, type: 'red_flag', text: 't', options: [{ id: 'yes', label: 'Yes' }], allow_free_text: true,
    allow_skip: false, needs_body: false }) as ChatQuestion;
  const host = (id: string, recordUnknown = jest.fn(), recordConfirmed = jest.fn()) => (
    { question: question(id), regionId: 'shoulder_right', recordConfirmed, recordUnknown });

  test('with no server the phone still holds the question it opened, saves nothing and says the matcher did not run', async () => {
    const h = host('chest');
    await act(() => startWriteIn(h, DANGER, { api: null, intakeId: null, lang: 'en' }));
    expect(held()).toEqual(['unable']);
    expect(h.recordUnknown).not.toHaveBeenCalled();
    expect(h.recordConfirmed).not.toHaveBeenCalled();
    expect(useWriteIn.getState().opened).toEqual(['unable']);
    expect(useWriteIn.getState().entries[0].notice).toBe('care.matchOffline');
  });

  test('when the words hold the question on screen, "nothing matched" does not save Not sure over it', async () => {
    const h = host('unable');
    const api = { baseUrl: 'x', call: async () => ({ match_id: 1, option_id: null, confidence: 0, needs_confirm: false,
      red_flag_hit: false, result: 'unknown', escalated: false }) } as never;
    await act(() => startWriteIn(h, DANGER, { api, intakeId: 'intake-1', lang: 'en', flags: { composer: true, redFlag: true } }));
    expect(h.recordUnknown).not.toHaveBeenCalled();
    expect(held()).toEqual(['unable']);
  });
});
