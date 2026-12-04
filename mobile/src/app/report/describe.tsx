import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppText } from '../../components/AppText';
import { DescriptionStep } from '../../description/DescriptionStep';
import { descriptionEnabled } from '../../description/flow';
import { routeAfterGate, routeAfterSafe } from '../../flow/intake';
import { SafeGuard } from '../../flow/SafeGuard';
import { openSafetySession } from '../../gate/safetySession';
import { useSession } from '../../store/session';
import { useT } from '../../store/settings';
import { SceneSheetContent, useSceneStep } from '../../ui/SceneSheetContent';
import { useTheme } from '../../ui/ThemeProvider';

/**
 * The patient's description. Only after the verdict SAFE (SafeGuard, which also sends the patient to a question that typed
 * words opened). Consent is required before server upload, and only a complete SAFE assessment can be sent. The words never
 * answer a safety question by themselves.
 */
export default function Describe() {
  const t = useT();
  const { colors } = useTheme();
  const mode = useSession((s) => s.mode) ?? 'region';
  const regionId = useSession((s) => s.selection?.regionId) ?? '';
  const next = () => routeAfterSafe(mode, useSession.getState().movementsBlocked);
  useSceneStep({ stepKey: 'describe', mode: 'questions', progress: { label: t('describe.title'), value: 1 } });
  /** Undefined while the saved assessment is being looked up. */
  const [intakeId, setIntakeId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    void openSafetySession().then((s) => { if (active) setIntakeId(s.activeId ?? null); }, () => { if (active) setIntakeId(null); });
    return () => { active = false; };
  }, []);

  // the same check the safe screen makes before moving on: the gate is run again on the saved answers
  async function go() {
    try {
      const output = await (await openSafetySession()).checkpoint();
      router.replace((output.verdict === 'SAFE' ? next() : routeAfterGate(output.verdict, useSession.getState().reaskDone)) as never);
    } catch { router.replace('/report/danger'); }
  }

  return (
    <SafeGuard>
      {descriptionEnabled() ? (
        <SceneSheetContent contentKey="describe" onBack={() => router.back()}>
          <AppText variant="secondary" color={colors.caution}>{t('describe.draft')}</AppText>
          {intakeId === undefined ? null : <DescriptionStep intakeId={intakeId} regionId={regionId} onDone={() => { void go(); }} />}
        </SceneSheetContent>
      ) : <Redirect href={next() as never} />}
    </SafeGuard>
  );
}
