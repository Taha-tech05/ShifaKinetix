import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppText } from '../../components/AppText';
import { DescriptionStep } from '../../description/DescriptionStep';
import { descriptionEnabled } from '../../description/flow';
import { routeAfterGate, routeAfterSafe } from '../../flow/intake';
import { openSafetySession } from '../../gate/safetySession';
import { useSession } from '../../store/session';
import { useT } from '../../store/settings';
import { SceneSheetContent, useSceneStep } from '../../ui/SceneSheetContent';
import { useTheme } from '../../ui/ThemeProvider';

/**
 * The patient's optional description follows pinpointing and any trace, before red-flag questions. Consent is required before
 * server upload, and only a complete assessment can be sent. The words never
 * answer a safety question by themselves.
 */
export default function Describe() {
  const t = useT();
  const { colors } = useTheme();
  const mode = useSession((s) => s.mode) ?? 'region';
  const regionId = useSession((s) => s.selection?.regionId) ?? '';
  const safe = useSession((s) => s.gateVerdict === 'SAFE');
  const next = () => safe ? routeAfterSafe(mode, useSession.getState().movementsBlocked) : '/report/basics';
  useSceneStep({ stepKey: 'describe', mode: 'questions', progress: { label: t('describe.title'), value: safe ? 1 : 0.25 } });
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

  return descriptionEnabled() ? (
        <SceneSheetContent contentKey="describe" onBack={() => router.back()}>
          <AppText variant="secondary" color={colors.caution}>{t('describe.draft')}</AppText>
          {intakeId === undefined ? null : <DescriptionStep intakeId={intakeId} regionId={regionId} onDone={() => { if (safe) void go(); else router.replace('/report/basics'); }} />}
        </SceneSheetContent>
      ) : <Redirect href={next() as never} />;
}
