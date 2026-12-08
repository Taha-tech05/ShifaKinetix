import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { create } from 'zustand';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { radius, spacing } from '../theme';
import { useServer } from './connection';
import { autoUploadEnabled } from './defaults';
import { markAssessmentFinished, savedAssessment, uploadSavedAssessment } from './uploadAssessment';
import type { UploadDeps } from './uploadAssessment';
import type { ApiClient } from '../storage/apiClient';
import { useMemo } from 'react';
import { useTheme } from '../ui/ThemeProvider';
import type { Palette } from '../ui/theme';

export type AutoUploadResult = { ok: true; intakeId: string } | { ok: false; message: string };

const NOT_UPLOADED = 'Saved on this phone. A doctor cannot see the report until the server confirms it.';

/**
 * The end of the safety flow, with no tapping: make sure a patient account is signed in (the fixed demo account if nobody is),
 * upload the saved assessment, and report whether the server confirmed every event. Never throws: every failure is a message.
 */
export async function autoUploadAssessment(isCurrent: () => boolean = () => true, deps?: UploadDeps, only?: string): Promise<AutoUploadResult> {
  try {
    if (useServer.getState().identity?.role !== 'patient') await useServer.getState().signInDemo('patient');
    const { api, identity, error } = useServer.getState();
    if (!api || identity?.role !== 'patient') return { ok: false, message: `${error || 'Could not sign in to the server.'} ${NOT_UPLOADED}` };
    const intakeId = only ?? (await savedAssessment(deps)).intakeId;
    if (!intakeId) return { ok: false, message: 'There is no saved assessment to send yet.' };
    const result = await uploadSavedAssessment(api, identity, intakeId, isCurrent, deps);
    if (result.remaining > 0) return { ok: false, message: `${result.remaining} saved answer(s) were not confirmed by the server. ${NOT_UPLOADED}` };
    useServer.getState().rememberIntake(intakeId);
    return { ok: true, intakeId };
  } catch (e) {
    return { ok: false, message: `${e instanceof Error && e.message ? e.message : 'The upload failed.'} ${NOT_UPLOADED}` };
  }
}

/**
 * The assessment that reached the end of the flow but is not confirmed by the server yet. Only such a finished assessment is
 * retried: uploading a half-answered one would make the server call it unclear. In memory only.
 */
export const usePendingUpload = create<{ intakeId: string | null }>(() => ({ intakeId: null }));

/** Never throws: a failure here must not stop the upload, which may be carrying a red flag. */
const markFinished = () => markAssessmentFinished().catch(() => undefined);

/** How often a failed upload is tried again while the app is open. */
export const RETRY_MS = 30_000;

let running: { intakeId: string | null; work: Promise<AutoUploadResult> } | null = null;

/** Forgets the pending upload and any upload still in flight (tests). */
export function resetPendingUpload(): void {
  running = null;
  usePendingUpload.setState({ intakeId: null });
}

/** One upload at a time. A screen and the retry share the upload of the SAME assessment; a different one waits its turn. */
async function upload(only?: string): Promise<AutoUploadResult> {
  const intakeId = only ?? await savedAssessment().then((v) => v.intakeId, () => null);
  while (running && running.intakeId !== intakeId) await running.work;
  if (running) return running.work;
  if (intakeId) usePendingUpload.setState({ intakeId });
  const work = autoUploadAssessment(() => true, undefined, intakeId ?? undefined).then((result) => {
    running = null;
    if (result.ok && usePendingUpload.getState().intakeId === result.intakeId) usePendingUpload.setState({ intakeId: null });
    return result;
  });
  running = { intakeId, work };
  return work;
}

/**
 * Before the AI chat starts: true once the server no longer holds this assessment as unfinished, sending what is left first. While it
 * is unfinished the server answers "unclear", which would send the patient back to the safety questions. On a slow connection the
 * upload takes a while, and it can find another upload running, so it is tried again. A server that cannot say gives true: the chat
 * request then reports its own error.
 */
export async function ensureUploadFinished(api: ApiClient, intakeId: string, isCurrent: () => boolean,
  attempts = 20, waitMs = 3000): Promise<boolean> {
  const unfinished = async () => {
    try {
      const v = await api.call('GET', `/intakes/${encodeURIComponent(intakeId)}/completion`) as { completion?: unknown } | null;
      return v?.completion === 'in_progress';
    } catch { return false; }
  };
  for (let i = 0; await unfinished(); i++) {
    if (i >= attempts || !isCurrent()) return false;
    if (i > 0) await new Promise((done) => setTimeout(done, waitMs));
    await upload(intakeId);
  }
  return true;
}

/** Sends an unconfirmed finished assessment again. Never interrupts a sign-in, and never signs a doctor or physiotherapist out. */
export async function retryPendingUpload(): Promise<void> {
  const { intakeId } = usePendingUpload.getState();
  const { status, identity } = useServer.getState();
  if (!autoUploadEnabled() || !intakeId || status === 'connecting' || (identity && identity.role !== 'patient')) return;
  await upload(intakeId);
}

/**
 * After the app is reopened (a restart signs out and forgets the pending upload): when a patient signs in and no assessment is
 * open, send whatever is still waiting from the last one. Its server result is NOT used here, because it may be unfinished; the
 * end screens compare it when the patient gets there again.
 */
export async function sendLeftoverEvents(deps?: UploadDeps): Promise<void> {
  const { api, identity } = useServer.getState();
  if (!autoUploadEnabled() || !api || identity?.role !== 'patient' || usePendingUpload.getState().intakeId) return;
  try {
    const session = await (deps ? deps.openSession() : (await import('../gate/safetySession')).openSafetySession());
    const store = await (deps ? deps.openStore() : (await import('../storage/nativeStore')).openIntakeStore());
    const intakeId = await store.latestIntake();
    if (session.activeId || !intakeId || (await store.pending(intakeId)).length === 0) return;
    await store.syncOrdered(intakeId, JSON.stringify([api.baseUrl, identity.id]), async (event) => { await api.send(event); });
  } catch { /* the events stay on the phone; the next sign-in or the end of a flow sends them */ }
}

/** Mounted once at the root: retries while the app is open, when it comes back to the front, and after a patient signs in. */
export function UploadRetry() {
  const waiting = usePendingUpload((s) => s.intakeId);
  const patient = useServer((s) => (s.identity?.role === 'patient' ? s.identity.id : null));
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => { void retryPendingUpload(); }, RETRY_MS);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') void retryPendingUpload(); });
    return () => { clearInterval(timer); sub?.remove(); };
  }, [waiting]);
  useEffect(() => {
    if (patient) void retryPendingUpload().then(() => sendLeftoverEvents());
  }, [patient]);
  return null;
}

/**
 * Put this on the screens where the safety flow ends (urgent, unclear, result). It uploads once and the patient stays on their
 * screen. A stricter server result takes over through server/serverStop.ts. If anything fails it says so, with a retry (the app
 * also retries on its own). `quiet` shows nothing after a successful upload.
 */
export function AutoUploadNotice({ quiet = false, onSent }: { quiet?: boolean; onSent?: (intakeId: string) => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [state, setState] = useState<{ phase: 'working' } | { phase: 'failed'; message: string; intakeId: string | null } | { phase: 'sent' } | { phase: 'off' }>(
    autoUploadEnabled() ? { phase: 'working' } : { phase: 'off' },
  );
  const delivered = useServer((s) => s.recentIntakeIds);
  const started = useRef(false);
  const alive = useRef(true);

  const run = useCallback(async () => {
    setState({ phase: 'working' });
    await markFinished();
    const result = await upload();
    if (!alive.current) return;
    if (result.ok) onSent?.(result.intakeId);
    setState(result.ok ? { phase: 'sent' } : { phase: 'failed', message: result.message, intakeId: usePendingUpload.getState().intakeId });
  }, [onSent]);
  // a failed upload that a background retry has since delivered is no longer shown as failed
  const sent = state.phase === 'sent' || (state.phase === 'failed' && !!state.intakeId && delivered.includes(state.intakeId));

  useEffect(() => {
    alive.current = true;
    if (autoUploadEnabled() && !started.current) {
      started.current = true;
      void run();
    }
    return () => { alive.current = false; };
  }, [run]);

  // these screens end the flow: "finished" is saved even when automatic upload is switched off (run() saves it when it is on)
  useEffect(() => {
    if (!autoUploadEnabled()) void markFinished();
  }, []);

  if (state.phase === 'off') return null;
  if (sent) return quiet ? null : <AppText variant="secondary" color={colors.muted}>Sent to the server.</AppText>;
  return (
    <View accessibilityRole="alert" style={[styles.box, state.phase === 'failed' && styles.failed]}>
      {state.phase === 'working' ? (
        <AppText variant="secondary" color={colors.text}>Sending your answers to the server…</AppText>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="warning-outline" size={20} color={colors.caution} />
            <AppText variant="bodyStrong" color={colors.caution}>Not sent to the server</AppText>
          </View>
          <AppText variant="secondary" color={colors.text}>{state.message}</AppText>
          <Button label="Try again" variant="outline" onPress={() => void run()} />
        </>
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  box: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.card, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  failed: { borderColor: colors.cautionBase, borderWidth: 2 },
});
