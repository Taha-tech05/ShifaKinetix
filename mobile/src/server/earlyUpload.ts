// Early upload, phone side (TA-6 b to d; server SD-6, docs/server-api.md "Early upload"). Taha decided on 2026-12-02 that the patient
// IS told that unfinished answers are uploaded (DEC-3): `start` is only called after that notice was on screen (EarlyUploadNotice).
//
// It can only make the server stricter: while an assessment is unfinished the server holds SAFE at CLARIFY and returns a red flag at
// once. Only a server RED_FLAG is applied before the end (recordServerGate with complete = false). The phone's own gate never waits
// for any of this, and every failure is silent here: the end-of-flow upload (autoUpload.tsx) still sends everything.
import { recordServerGate } from './serverStop';
import { autoUploadEnabled } from './defaults';
import { useServer } from './connection';
import type { ApiClient } from '../storage/apiClient';
import type { IntakeStore } from '../storage/intakeStore';

type Store = Pick<IntakeStore, 'region' | 'contentVersion' | 'syncOrdered' | 'answers' | 'lastContextKey' | 'isFinished' | 'pending' | 'markServerStarted' | 'serverStarted'>;
export interface EarlyDeps {
  openStore: () => Promise<Store>;
  activeId: () => Promise<string | null>;
}
const defaults: EarlyDeps = {
  openStore: async () => (await import('../storage/nativeStore')).openIntakeStore(),
  activeId: async () => (await (await import('../gate/safetySession')).openSafetySession()).activeId,
};

let pumping: Promise<void> | null = null;

export const resetEarlyUpload = () => { pumping = null; };

async function patientApi(): Promise<{ api: ApiClient; who: string } | null> {
  const server = useServer.getState();
  if (server.identity?.role !== 'patient') {
    // never sign a doctor or physiotherapist out for this
    if (server.identity) return null;
    await server.signInDemo('patient').catch(() => undefined);
  }
  const { api, identity } = useServer.getState();
  return api && identity?.role === 'patient' ? { api, who: JSON.stringify([api.baseUrl, identity.id]) } : null;
}

/**
 * (b) Create the server record of a NEW assessment before its first answer. Call it only after the notice was shown. Offline or
 * refused: nothing happens, and the assessment is uploaded at the end as before (the server then marks it `not_recorded`).
 */
export async function beginEarlyUpload(deps: EarlyDeps = defaults): Promise<boolean> {
  try {
    if (!autoUploadEnabled()) return false;
    const intakeId = await deps.activeId();
    if (!intakeId) return false;
    const conn = await patientApi();
    if (!conn) return false;
    const store = await deps.openStore();
    const region = await store.region(intakeId);
    const contentVersion = await store.contentVersion(intakeId);
    await conn.api.call('POST', `/intakes/${encodeURIComponent(intakeId)}/start`, { region, contentVersion });
    await store.markServerStarted(intakeId);
    // The write-in matcher is scoped to a server-confirmed intake. Register the acknowledged start now,
    // rather than waiting until the whole assessment is uploaded at the end.
    useServer.getState().rememberIntake(intakeId);
    return true;
  } catch { return false; }
}

/**
 * (c) Send what is saved so far, in order, then read the server's result. Only a red flag is applied (never a SAFE or CLARIFY of an
 * unfinished assessment). One pump at a time; the phone's own gate never waits for it.
 */
export async function pumpEarlyUpload(deps: EarlyDeps = defaults): Promise<void> {
  if (pumping) return pumping;
  pumping = (async () => {
    try {
      const intakeId = await deps.activeId();
      if (!intakeId) return;
      const store = await deps.openStore();
      if (!(await store.serverStarted(intakeId))) return;
      if ((await store.pending(intakeId)).length === 0) return;
      const conn = await patientApi();
      if (!conn) return;
      await store.syncOrdered(intakeId, conn.who, async (event) => { await conn.api.send(event); });
      recordServerGate(intakeId, await conn.api.gate(intakeId), false);
    } catch { /* kept on the phone; the next answer or the end of the flow sends it */ } finally { pumping = null; }
  })();
  return pumping;
}

/**
 * (d) "That was everything": only for an assessment the server holds as `in_progress`, only when the phone has reached an end
 * screen and nothing waits to be sent. The server accepts it only if it holds exactly these answers and this last snapshot; if not
 * it stays unfinished, which can never be less careful. Never sends typed words. Returns whether the server now has it complete.
 */
export async function finalizeIfStarted(api: ApiClient, intakeId: string,
  store: Pick<Store, 'answers' | 'lastContextKey' | 'isFinished' | 'pending' | 'serverStarted'>): Promise<boolean> {
  if (!(await store.serverStarted(intakeId))) return false;
  const path = `/intakes/${encodeURIComponent(intakeId)}`;
  const completion = await api.call('GET', `${path}/completion`) as { completion?: unknown } | null;
  if (completion?.completion !== 'in_progress') return completion?.completion === 'complete';
  if (!(await store.isFinished(intakeId)) || (await store.pending(intakeId)).length > 0) return false;
  const answers = (await store.answers(intakeId)).map((a) => ({ questionId: a.questionId, value: a.value, state: a.state }));
  const done = await api.call('POST', `${path}/finalize`, { answers, contextKey: await store.lastContextKey(intakeId) }) as { completion?: unknown } | null;
  return done?.completion === 'complete';
}
