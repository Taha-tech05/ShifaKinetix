import { Redirect, router } from 'expo-router';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { regionLabel } from '../../regions/labels';
import { useSession } from '../../store/session';
import { useT } from '../../store/settings';
import { BotBubble, ChipRow } from '../../ui/chat';
import { Chip } from '../../ui/Chip';
import { SceneSheetContent, useSceneStep } from '../../ui/SceneSheetContent';
import { HelperCallout } from '../../ui/feedback';
import { useTheme } from '../../ui/ThemeProvider';
import { useEffect, useRef, useState } from 'react';
import { RadioCard } from '../../components/RadioCard';
import { useExtent } from '../../trace/extent';
import type { PainExtent } from '../../trace/extent';
import { painTraceEnabled } from '../../trace/flag';
import { useTrace } from '../../trace/store';
import { openSafetySession } from '../../gate/safetySession';

function clearSavedTrace() {
  useTrace.getState().reset();
  void openSafetySession().then(async (session) => {
    if (session.activeId) await (await import('../../storage/nativeStore')).openIntakeStore().then((store) => store.clearPainTrace(session.activeId!));
  }).catch(() => undefined);
}

/**
 * P5 (design): the body fills the screen (it lives in report/_layout) and the sheet shows what was tapped and Next. Exact mode
 * highlights only the structure under the finger. Region mode highlights the whole area. The tap callout names the region.
 */
export default function Body() {
  const t = useT();
  const { colors } = useTheme();
  const mode = useSession((s) => s.mode);
  const selection = useSession((s) => s.selection);
  const extent = useExtent((s) => s.extent);
  const setExtent = useExtent((s) => s.setExtent);
  const [pickedExtent, setPickedExtent] = useState<PainExtent | null>(extent);
  // a gentle amber hint when Next is pressed before what it needs is there (presentation only: nothing is saved or skipped)
  const [hint, setHint] = useState<'region' | 'option' | null>(null);
  const askExtent = mode === 'exact' && painTraceEnabled();
  const previousSelection = useRef(selection);
  useEffect(() => {
    if (previousSelection.current && selection && previousSelection.current !== selection) {
      setExtent(null);
      setPickedExtent(null);
      clearSavedTrace();
    }
    previousSelection.current = selection;
  }, [selection, setExtent]);
  const label = selection ? regionLabel(selection.regionId, selection.subRegionId) : null;
  useSceneStep({ stepKey: 'body', mode: 'questions', progress: { label: t('scene.phasePoint'), value: 0.1 } });
  if (!mode) return <Redirect href="/report/fork" />;
  return (
    <SceneSheetContent contentKey={label ? 'body-picked' : 'body-empty'} onBack={() => router.back()}>
      <BotBubble>{t('body.title')}</BotBubble>
      <AppText variant="secondary" color={colors.muted}>
        {label ? t('body.tapToChange') : t('body.tapToChoose')}
      </AppText>
      {label ? (
        <>
          <ChipRow>
            <Chip large selected label={label} />
          </ChipRow>
          {askExtent ? <>
            <BotBubble>{t('trace.howMany')}</BotBubble>
            <RadioCard icon="radio-button-on-outline" title={t('trace.onePoint')} sub={t('trace.onePointSub')} selected={pickedExtent === 'one'} onPress={() => { setHint(null); setPickedExtent('one'); }} />
            <RadioCard icon="git-branch-outline" tone="navy" title={t('trace.several')} sub={t('trace.severalSub')} selected={pickedExtent === 'several'} onPress={() => { setHint(null); setPickedExtent('several'); }} />
          </> : null}
          {hint === 'option' && askExtent && !pickedExtent ? <HelperCallout text={t('ux.pickOption')} /> : null}
          <Button label={t('common.next')} disabled={askExtent && !pickedExtent} onDisabledPress={() => setHint('option')} onPress={() => {
            setExtent(askExtent ? pickedExtent : null);
            if (pickedExtent !== 'several' || !askExtent) clearSavedTrace();
            router.push('/report/confirm');
          }} />
        </>
      ) : (
        <>
          {/* no spot yet: Next explains what is needed instead of doing nothing */}
          {hint === 'region' ? <HelperCallout text={t('ux.pickRegion')} /> : null}
          <Button label={t('common.next')} disabled onDisabledPress={() => setHint('region')} onPress={() => undefined} />
        </>
      )}
    </SceneSheetContent>
  );
}
