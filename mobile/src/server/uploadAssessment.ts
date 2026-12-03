import type { Verdict } from '../gate/evaluate';
import { finalizeIfStarted } from './earlyUpload';
import { recordServerGate } from './serverStop';
import type { ApiClient, ApiIdentity } from '../storage/apiClient';
import type { IntakeStore } from '../storage/intakeStore';

export interface SafetySessionLike { activeId: string | null; checkpoint: () => Promise<unknown> }
export interface UploadDeps {
  openSession: () => Promise<SafetySessionLike>;
  openStore: () => Promise<Pick<IntakeStore, 'latestIntake' | 'pending' | 'syncOrdered' | 'markFinished' | 'isFinished' | 'answers' | 'lastContextKey' | 'serverStarted'>>;
}

const defaults: UploadDeps = {
  openSession: async () => (await import('../gate/safetySession')).openSafetySession(),
  openStore: async () => (await import('../storage/nativeStore')).openIntakeStore(),
};

/** The assessment on this phone that can be uploaded, and how many saved events are still waiting. */
export async function savedAssessment(deps: UploadDeps = defaults): Promise<{ intakeId: string | null; pending: number }> {
  const session = await deps.openSession();
  const store = await deps.openStore();
  const intakeId = session.activeId ?? await store.latestIntake();
  return { intakeId, pending: intakeId ? (await store.pending(intakeId)).length : 0 };
}

/**
 * The patient is on an end screen: remember on the phone that the open assessment is finished, whether or not it gets uploaded.
 * The current context is saved first, so it cannot make the assessment unfinished a moment later. If that save fails it is marked
 * all the same: "finished" only lets a stricter server result apply. With no open assessment nothing is marked, because the newest
 * saved one may be half-done.
 */
export async function markAssessmentFinished(deps: UploadDeps = defaults): Promise<void> {
  const session = await deps.openSession();
  const intakeId = session.activeId;
  if (!intakeId) return;
  await session.checkpoint().catch(() => undefined);
  await (await deps.openStore()).markFinished(intakeId);
}

export interface UploadResult { sent: number; remaining: number; finished: boolean; serverVerdict: Verdict }

/**
 * Uploads the saved events in order and then asks the server for its own verdict on them. Same steps as the "Saved assessment and
 * sync" form (gate/AssessmentSync.tsx): the server must confirm who this is, every event must be acknowledged, and a failure
 * leaves the data on the phone. `isCurrent` lets the caller stop an upload whose screen is gone.
 */
export async function uploadSavedAssessment(api: ApiClient, expected: ApiIdentity, intakeId: string, isCurrent: () => boolean,
  deps: UploadDeps = defaults): Promise<UploadResult> {
  const user = await api.identity();
  if (user.role !== 'patient' || user.id !== expected.id) throw new Error('Sign in again with the assessment account.');
  const session = await deps.openSession();
  if (session.activeId === intakeId) await session.checkpoint();
  const store = await deps.openStore();
  const result = await store.syncOrdered(intakeId, JSON.stringify([api.baseUrl, user.id]), async (event) => {
    if (!isCurrent()) throw new Error('Upload stopped. Remaining data is retained.');
    await api.send(event);
  });
  // early upload (SD-6): an assessment started on the server is finalized first, so the result read next is for the whole of it.
  // A failure leaves it unfinished on the server, which holds SAFE at CLARIFY: never less careful.
  if (result.remaining === 0) await finalizeIfStarted(api, intakeId, store).catch(() => false);
  const gate = await api.gate(intakeId);
  // read after the server answered: an answer changed while we waited makes the assessment unfinished again
  const finished = await store.isFinished(intakeId);
  // a stricter server result takes over at once (server/serverStop.ts); it can never make the phone's result less careful.
  // An empty queue is not enough: the server has judged the whole assessment only when it is also finished. A red flag never waits.
  recordServerGate(intakeId, gate, result.remaining === 0 && finished);
  return { sent: result.sent, remaining: result.remaining, finished, serverVerdict: gate.verdict };
}
