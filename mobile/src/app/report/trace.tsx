import { Redirect, router } from 'expo-router';
import { AppText } from '../../components/AppText';
import { afterTrace } from '../../description/flow';
import { SafeGuard } from '../../flow/SafeGuard';
import { routeAfterGate } from '../../flow/intake';
import { openSafetySession } from '../../gate/safetySession';
import { useSession } from '../../store/session';
import { useT } from '../../store/settings';
import { useExtent } from '../../trace/extent';
import { painTraceEnabled } from '../../trace/flag';
import { useTrace } from '../../trace/store';
import { traceOf } from '../../trace/state';
import { TraceControls } from '../../trace/TraceControls';
import { SceneSheetContent, useSceneStep } from '../../ui/SceneSheetContent';
import { useTheme } from '../../ui/ThemeProvider';

/**
 * "Where does the pain travel?" Only after the verdict SAFE (SafeGuard), and only with the switch on. The trace stays on this phone
 * and never changes the safety check. Draft, awaiting clinician review.
 */
export default function Trace() {
  const t = useT();
  const { colors } = useTheme();
  const mode = useSession((s) => s.mode) ?? 'region';
  const extent = useExtent((s) => s.extent);
  const next = () => afterTrace(mode, useSession.getState().movementsBlocked);
  useSceneStep({ stepKey: 'trace', mode: 'questions', progress: { label: t('trace.title'), value: 1 } });

  // the same check the safe screen makes before moving on: the gate is run again on the saved answers
  async function go() {
    try {
      const session = await openSafetySession();
      const state = useSession.getState();
      const trace = traceOf(useTrace.getState().trace, state.sex ?? 'male');
      if (trace && session.activeId) {
        const store = await (await import('../../storage/nativeStore')).openIntakeStore();
        await store.savePainTrace(session.activeId, trace);
      }
      const output = await session.checkpoint(trace ?? undefined);
      router.replace((output.verdict === 'SAFE' ? next() : routeAfterGate(output.verdict, useSession.getState().reaskDone)) as never);
    } catch { router.replace('/report/danger'); }
  }

  return (
    <SafeGuard>
      {painTraceEnabled() && extent === 'several' ? (
        <SceneSheetContent contentKey="trace" onBack={() => router.back()}>
          <AppText variant="secondary" color={colors.caution}>{t('trace.draft')}</AppText>
          <TraceControls onDone={() => { void go(); }} onSkip={() => { useTrace.getState().reset(); void go(); }} />
        </SceneSheetContent>
      ) : <Redirect href={next() as never} />}
    </SafeGuard>
  );
}
