import { Redirect, router } from 'expo-router';
import { AppText } from '../../components/AppText';
import { afterTrace } from '../../description/flow';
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
 * "Where does the pain travel?" Asked immediately after multiple muscles are selected, before the description and safety questions.
 * The trace stays on this phone and never changes the safety check. Draft, awaiting clinician review.
 */
export default function Trace() {
  const t = useT();
  const { colors } = useTheme();
  const mode = useSession((s) => s.mode) ?? 'region';
  const extent = useExtent((s) => s.extent);
  const next = () => afterTrace(mode, useSession.getState().movementsBlocked);
  useSceneStep({ stepKey: 'trace', mode: 'questions', progress: { label: t('trace.title'), value: 1 } });

  async function go(skip = false) {
    try {
      const session = await openSafetySession();
      const state = useSession.getState();
      if (skip) useTrace.getState().reset();
      const trace = traceOf(useTrace.getState().trace, state.sex ?? 'male');
      if (trace && session.activeId) {
        const store = await (await import('../../storage/nativeStore')).openIntakeStore();
        await store.savePainTrace(session.activeId, trace);
      }
      router.replace(next() as never);
    } catch { router.replace('/report/danger'); }
  }

  return painTraceEnabled() && extent === 'several' ? (
        <SceneSheetContent contentKey="trace" onBack={() => router.back()}>
          <AppText variant="secondary" color={colors.caution}>{t('trace.draft')}</AppText>
          <TraceControls onDone={() => { void go(); }} onSkip={() => { void go(true); }} />
        </SceneSheetContent>
      ) : <Redirect href={next() as never} />;
}
