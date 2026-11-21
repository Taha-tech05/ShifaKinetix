import { router } from 'expo-router';
import { useState } from 'react';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { RadioCard } from '../../components/RadioCard';
import type { BodySex } from '../../regions/types';
import { useSession } from '../../store/session';
import { useT } from '../../store/settings';
import { BotBubble } from '../../ui/chat';
import { SceneSheetContent, useSceneStep } from '../../ui/SceneSheetContent';
import { useTheme } from '../../ui/ThemeProvider';

/** First step after "Report a symptom": which 3D body to show (male or female). No body is drawn until it is chosen. */
export default function Sex() {
  const t = useT();
  const { colors } = useTheme();
  const saved = useSession((s) => s.sex);
  const setSex = useSession((s) => s.setSex);
  const [picked, setPicked] = useState<BodySex | null>(saved);
  useSceneStep({ stepKey: 'sex', mode: 'questions', progress: { label: t('scene.phasePoint'), value: 0.07 } });
  return (
    <SceneSheetContent contentKey="sex" onBack={() => router.back()}>
      <BotBubble>
        <AppText variant="bodyStrong">{t('sex.title')}</AppText>
        <AppText variant="secondary" color={colors.muted}>
          {t('sex.subtitle')}
        </AppText>
      </BotBubble>
      <RadioCard icon="male-outline" tone="navy" title={t('sex.male')} sub={t('sex.maleSub')} selected={picked === 'male'} onPress={() => setPicked('male')} />
      <RadioCard icon="female-outline" tone="navy" title={t('sex.female')} sub={t('sex.femaleSub')} selected={picked === 'female'} onPress={() => setPicked('female')} />
      <Button
        label={t('common.next')}
        disabled={!picked}
        onPress={() => {
          if (!picked) return;
          setSex(picked);
          router.push('/report/fork');
        }}
      />
    </SceneSheetContent>
  );
}
