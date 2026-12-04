import { router } from 'expo-router';
import { create } from 'zustand';
import type { TKey } from '../../i18n';
import { CareError } from '../../care/careError';
import type { ChatLang } from '../../care/chatApi';
import { bankFor } from '../../gate/evaluate';
import { gateRegion } from '../../gate/region';
import { useServer } from '../../server/connection';
import { useSession } from '../../store/session';
import { useSettings } from '../../store/settings';
import type { ApiClient } from '../../storage/apiClient';
import type { ChatQuestion, MatchResult } from '../types';
import { composerAllowed } from './helpers';
import { screenTyped } from '../../description/screenTyped';
import { canCheckLang } from '../../description/localDetector';
import { regionKeyOf } from '../../regions/registry';
import { openAssessmentId } from '../../care/phoneAssessment';
import { confirmWriteIn, proposeWriteIn, rejectWriteIn } from './writeInMatch';

/**
 * The live write-in: what happens to words the patient types under a question (subject to composer, region and language readiness).
 *
 *   propose -> "Did you mean ...?" (ConfirmMatchBubble) -> the patient taps -> confirm -> ONLY THEN the chip answer is recorded.
 *
 * A proposal is never an answer. Two outcomes, decided by whether the matcher ran (DEC-7):
 *  - it ran and the patient declined or nothing matched: "unknown" is recorded (state unknown, value null: never No, never 0).
 *  - it could not run (server error, offline, not connected, the intake not on the server yet, a question it cannot handle) or the confirm
 *    failed: NOTHING is recorded. The question stays open for the patient's own tap, and the patient is told why in plain words.
 * The gate decides after every recorded answer exactly as before: nothing here touches it.
 * What the patient typed stays on this phone: it is sent to POST /answers/match and nowhere else, and it is never logged.
 */

/** What a screen gives the flow for the question that is open. The two `record` callbacks are the screen's own, existing save paths. */
export interface WriteInHost {
  question: ChatQuestion;
  regionId: string | null | undefined;
  /** The patient confirmed this option: save it like the chip tap (same value the chip would save). Called only after the server confirm succeeded. */
  recordConfirmed: (optionId: string) => void;
  /** Save "unknown" like the Not sure tap (state unknown, value null). */
  recordUnknown: () => void;
  /** False when the question was answered by other means while the proposal was waiting: nothing is then recorded. Default true. */
  stillOpen?: () => boolean;
}

export interface WriteInDeps {
  /** The patient's server connection, or null (not connected as a patient). */
  api: ApiClient | null;
  /** The id of the intake the SERVER already has, or null. The matcher needs it; without it nothing is sent. */
  intakeId: string | null;
  lang: ChatLang;
  flags?: { composer: boolean; redFlag: boolean };
}

export type WriteInStatus = 'working' | 'pending' | 'escalation' | 'done';
export interface WriteInEntry {
  id: number;
  questionId: string;
  /** Exactly as typed. Phone only. */
  text: string;
  question: ChatQuestion;
  status: WriteInStatus;
  match: MatchResult | null;
  /** A plain sentence for the patient once the entry is done (null: nothing to add). */
  notice: TKey | null;
}

/** Notices for a matcher that could not run: nothing is recorded, and the patient is also told what to do next (tap, urgent help). */
export const NOT_USED_NOTICES: ReadonlySet<TKey> = new Set<TKey>(['care.matchOffline', 'care.matchNoRecord', 'care.matchUnreachable',
  'care.matchFailed', 'care.matchNotConfirmed', 'care.matchNotForThis']);

/**
 * No usable answer from the server (network down, wrong address, timed out). The matcher client reports that as a 'network' CareError with
 * no status; a refusal carries a status and is not this.
 */
export function isUnreachable(e: unknown): boolean {
  return e instanceof CareError && e.kind === 'network' && e.status === null;
}

interface WriteInState {
  entries: WriteInEntry[];
  /** The connection whose server could not be reached: typed answers stay off for it until the server answers again. */
  unreachable: ApiClient | null;
  /**
   * Fixed questions a typed message opened that the patient has not answered since. The server holds its result until each is
   * answered, so the safety screen asks every one of them before it moves on (gate/SafetyQuestionnaire.tsx). In memory only.
   */
  opened: string[];
  open: (ids: string[]) => void;
  /** The patient answered this question: it is no longer waiting. */
  asked: (id: string) => void;
  clearOpened: () => void;
  setUnreachable: (api: ApiClient | null) => void;
  add: (e: Omit<WriteInEntry, 'id'>) => number;
  patch: (id: number, p: Partial<WriteInEntry>) => void;
  reset: () => void;
}

export const useWriteIn = create<WriteInState>((set, get) => ({
  entries: [],
  unreachable: null,
  opened: [],
  open: (ids) => set((s) => ({ opened: [...s.opened, ...ids.filter((id) => !s.opened.includes(id))] })),
  asked: (id) => set((s) => (s.opened.includes(id) ? { opened: s.opened.filter((x) => x !== id) } : s)),
  clearOpened: () => set({ opened: [] }),
  setUnreachable: (unreachable) => set({ unreachable }),
  add: (e) => {
    const id = get().entries.length + 1;
    set((s) => ({ entries: [...s.entries, { ...e, id }] }));
    return id;
  },
  patch: (id, p) => set((s) => ({ entries: s.entries.map((e) => (e.id === id ? { ...e, ...p } : e)) })),
  reset: () => { set({ entries: [], unreachable: null, opened: [] }); live.clear(); },
}));

interface Live { host: WriteInHost; api: ApiClient; matchId: number; opened: string[]; held: boolean }
const live = new Map<number, Live>();

/** Only a yes/no or choice question can be matched. Several-at-once, numeric and movement questions are never sent. */
export function matchable(q: ChatQuestion): boolean {
  return q.input !== 'multi' && q.input !== 'numeric' && q.type !== 'movement';
}

export async function defaultWriteInDeps(): Promise<WriteInDeps> {
  const s = useServer.getState();
  const api = s.status === 'connected' && s.identity?.role === 'patient' ? s.api : null;
  let intakeId: string | null = null;
  if (api) {
    try {
      const session = await (await import('../../gate/safetySession')).openSafetySession();
      // the server only knows an intake that was uploaded in this run; the phone never invents one
      if (session.activeId && s.recentIntakeIds.includes(session.activeId)) intakeId = session.activeId;
    } catch { intakeId = null; }
  }
  return { api, intakeId, lang: (useSettings.getState().language ?? 'en') as ChatLang };
}

// another spot is another assessment: nothing opened for the old one waits for it
useSession.subscribe((next, previous) => {
  if (next.selection !== previous.selection) useWriteIn.getState().clearOpened();
});

/** Ask the fixed question(s) the server opened, as normal questions (the existing review route). Nothing is answered. */
function askOpened(id: number): void {
  const c = live.get(id);
  if (!c || c.opened.length === 0) return;
  const ids = c.opened;
  c.opened = [];
  askQuestions(c.host, ids);
}

function askQuestions(host: WriteInHost, ids: string[]): void {
  const bank = bankFor(gateRegion(host.regionId));
  // an id the phone has no question for is not asked here: the safety flow asks every required question anyway
  const waiting = ids.filter((q) => q !== host.question.id && bank?.questions.some((b) => b.questionId === q));
  useWriteIn.getState().open(waiting); // every one of them, also one the normal path would skip
  if (waiting[0]) router.push({ pathname: '/report/danger', params: { review: waiting[0] } } as never);
}

function done(id: number, notice: TKey | null): void {
  useWriteIn.getState().patch(id, { status: 'done', notice });
  askOpened(id);
  live.delete(id);
}

/** The matcher ran, but no option was confirmed: "unknown". */
function unmatched(id: number, host: WriteInHost, notice: TKey): void {
  // a question the typed words hold is left open: saving "unknown" by itself would release the hold without a tap
  if (!live.get(id)?.held && (host.stillOpen?.() ?? true)) host.recordUnknown();
  done(id, notice);
}

/** The matcher could not run or finish: nothing is recorded, so the question stays open and unanswered (never "no"). */
function notRun(id: number, notice: TKey): void {
  done(id, notice);
}

/**
 * The composer sent text. With the flags off (or for a question that takes no typed text) this does nothing but call `legacy`: the exact
 * behaviour from before, and no network call. Otherwise it starts the write-in flow.
 */
export function submitWriteIn(host: WriteInHost, text: string, legacy: () => void, deps?: WriteInDeps): Promise<void> {
  const lang = deps?.lang ?? ((useSettings.getState().language ?? 'en') as ChatLang);
  if (!canCheckLang(regionKeyOf(host.regionId), lang)) return Promise.resolve();
  if (!composerAllowed(host.question, host.regionId, deps?.flags)) { legacy(); return Promise.resolve(); }
  return startWriteIn(host, text, deps);
}

export async function startWriteIn(host: WriteInHost, text: string, deps?: WriteInDeps): Promise<void> {
  const lang = deps?.lang ?? ((useSettings.getState().language ?? 'en') as ChatLang);
  if (!canCheckLang(regionKeyOf(host.regionId), lang)) return;
  const id = useWriteIn.getState().add({ questionId: host.question.id, text, question: host.question, status: 'working', match: null, notice: null });
  // the phone's own check comes first, before anything is sent, and works with no server
  const local = screenTyped(await openAssessmentId(), host.regionId, text);
  /** The matcher could not run: nothing is recorded, and what the phone's check opened is still asked. */
  const stopped = (notice: TKey) => { notRun(id, notice); askQuestions(host, local.opened); };
  if (!matchable(host.question)) return stopped('care.matchNotForThis');
  const d = deps ?? await defaultWriteInDeps();
  if (!d.api) return stopped('care.matchOffline');
  if (!d.intakeId) return stopped('care.matchNoRecord');
  let p;
  try { p = await proposeWriteIn(d.api, d.intakeId, host.regionId, host.question, text, d.lang, d.flags); } catch (e) {
    // only the kind of failure is read: the error is never shown or logged
    if (!isUnreachable(e)) return stopped('care.matchFailed');
    useWriteIn.getState().setUnreachable(d.api);
    return stopped('care.matchUnreachable');
  }
  if (!p) return stopped('care.matchFailed');
  useWriteIn.getState().setUnreachable(null);
  const opened = [...new Set([...p.openedQuestionIds, ...local.opened])];
  live.set(id, { host, api: d.api, matchId: p.matchId, opened, held: local.opened.includes(host.question.id) });
  if (p.result.redFlagHit) {
    // a danger hit: only the fixed escalation prompt; nothing is answered. A fixed question the server opened is asked next.
    useWriteIn.getState().patch(id, { status: 'escalation', match: p.result });
    askOpened(id);
    return;
  }
  if (local.opened.some((q) => q !== host.question.id)) askOpened(id); // the phone found what the server did not
  // the server never read the words for an answer: nothing is saved, not even "unknown", and no option is offered (DEC-7)
  if (p.couldNotRun) return notRun(id, 'care.matchFailed');
  const option = p.result.optionId ? host.question.options.find((o) => o.id === p.result.optionId) : undefined;
  if (!option) return unmatched(id, host, 'care.matchNone');
  useWriteIn.getState().patch(id, { status: 'pending', match: p.result });
}

/** The patient tapped the proposed option. Only after the server confirms is the answer recorded. */
export async function confirmEntry(id: number, optionId: string): Promise<void> {
  const c = live.get(id);
  if (!c) return;
  useWriteIn.getState().patch(id, { status: 'working' });
  // the words were already checked when the proposal was made: only the confirm failed
  try { await confirmWriteIn(c.api, c.matchId, optionId, false); } catch (e) {
    if (isUnreachable(e)) useWriteIn.getState().setUnreachable(c.api);
    return notRun(id, 'care.matchNotConfirmed');
  }
  if (c.host.stillOpen?.() ?? true) c.host.recordConfirmed(optionId);
  done(id, null);
}

/** "None of these": the server is told, and the answer is unknown. */
export async function noneEntry(id: number): Promise<void> {
  const c = live.get(id);
  if (!c) return;
  try { await rejectWriteIn(c.api, c.matchId); } catch { /* the phone records unknown either way */ }
  unmatched(id, c.host, 'care.matchDeclined');
}

/** "Change": back to the buttons. Nothing is recorded; the question stays open for the patient's own tap. */
export function changeEntry(id: number): void {
  const c = live.get(id);
  if (!c) return;
  void rejectWriteIn(c.api, c.matchId).catch(() => undefined);
  done(id, 'care.matchChanged');
}

/** The question on screen changed: a proposal for another question is dropped without recording anything. */
export function supersedeExcept(questionId: string | null): void {
  if (questionId === null) return;
  for (const e of useWriteIn.getState().entries) {
    if ((e.status === 'pending' || e.status === 'escalation') && e.questionId !== questionId) done(e.id, null);
  }
}
