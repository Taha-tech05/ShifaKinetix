import { Redirect, router } from 'expo-router';
import { AppText } from '../../components/AppText';
import { regionLabel } from '../../regions/labels';
import { useSession } from '../../store/session';
import { useT } from '../../store/settings';
import { BotBubble, ChipRow } from '../../ui/chat';
import { Chip } from '../../ui/Chip';
import { SceneSheetContent, useSceneStep } from '../../ui/SceneSheetContent';
import { useTheme } from '../../ui/ThemeProvider';
import { useExtent } from '../../trace/extent';
import { painTraceEnabled } from '../../trace/flag';
import { useState } from 'react';
import { randomUUID } from 'expo-crypto';
import { openSafetySession } from '../../gate/safetySession';
import { beginEarlyUpload } from '../../server/earlyUpload';
import { EarlyUploadNotice } from '../../server/EarlyUploadNotice';

/**
 * P6 (design): "You selected: <side and region>, <area>" as a confirm bubble with chips: Yes, that's right / Change.
 * The label is the region name only. The small line names the closest structure under the finger as a hint, and the note says
 * this is where the patient tapped, not a diagnosis.
 */
export default function Confirm() {
  const t = useT();
  const { colors } = useTheme();
  const selection = useSession((s) => s.selection);
  const extent = useExtent((s) => s.extent);
  const [starting, setStarting] = useState(false);
  const label = selection ? regionLabel(selection.regionId, selection.subRegionId) : null;
  useSceneStep({ stepKey: 'confirm', mode: 'questions', progress: { label: t('scene.phasePoint'), value: 0.2 } });
  if (!selection || !label) return <Redirect href="/report/body" />;

  const hit = selection.hitStructure;
  const hint = hit ? t(hit.kind === 'bone' ? 'confirm.closestBone' : 'confirm.closestSurface', { name: hit.name }) : null;
  async function continueAssessment() {
    if (starting) return;
    setStarting(true);
    try {
      const session = await openSafetySession();
      // Establish the phone's assessment before the optional description screen needs its ID.
      // Reuse it when the patient backs up to this confirmation in the same flow.
      if (!session.activeId) await session.start(randomUUID());
      // The notice is visible below before this starts uploading the unfinished intake.
      // Wait for the acknowledgement so typed safety answers can be enabled on arrival.
      await beginEarlyUpload();
      router.push(painTraceEnabled() && extent === 'several' ? '/report/trace' : '/report/describe');
    } catch {
      // Keep the on-device assessment usable even if local persistence or the server is unavailable.
      router.push(painTraceEnabled() && extent === 'several' ? '/report/trace' : '/report/describe');
    } finally {
      setStarting(false);
    }
  }
  return (
    <SceneSheetContent contentKey="confirm" onBack={() => router.back()}>
      <BotBubble label={`${t('confirm.selectedLabel')}: ${label}`}>
        <AppText variant="secondary" color={colors.muted}>
          {t('confirm.selectedLabel')}
        </AppText>
        <AppText variant="h2" color={colors.text}>
          {label}
        </AppText>
        {hint ? (
          <AppText variant="secondary" color={colors.muted}>
            {hint}
          </AppText>
        ) : null}
      </BotBubble>
      <EarlyUploadNotice />
      <ChipRow>
        <Chip large label={t('confirm.yes')} selected disabled={starting} onPress={() => { void continueAssessment(); }} />
        <Chip large label={t('common.change')} onPress={() => router.back()} />
      </ChipRow>
      <AppText variant="secondary" color={colors.muted}>
        {t('confirm.notDiagnosis')}
      </AppText>
    </SceneSheetContent>
  );
}
