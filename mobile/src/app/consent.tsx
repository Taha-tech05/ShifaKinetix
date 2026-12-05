import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { IconTile } from '../components/IconTile';
import { Screen } from '../components/Screen';
import type { TKey } from '../i18n';
import { useSettings, useT } from '../store/settings';
import { useMemo } from 'react';
import { useTheme } from '../ui/ThemeProvider';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { CARD_STAGGER_MS, enterDown } from '../ui/motion';
import type { Palette } from '../ui/theme';


const POINTS: { icon: 'document-text-outline' | 'cloud-upload-outline' | 'log-out-outline'; tone: 'teal' | 'navy' | 'safe'; text: TKey }[] = [
  { icon: 'document-text-outline', tone: 'teal', text: 'consent.p1' },
  { icon: 'cloud-upload-outline', tone: 'navy', text: 'consent.p2' },
  { icon: 'log-out-outline', tone: 'safe', text: 'consent.p3' },
];

/** Consent (design P2b): three short cards, I agree, Not now. */
export default function Consent() {
  const reduceMotion = useReducedMotion();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const giveConsent = useSettings((s) => s.giveConsent);
  return (
    <Screen
      onBack={() => router.back()}
      footer={
        <>
          <Button
            label={t('consent.agree')}
            onPress={() => {
              giveConsent();
              router.replace('/home');
            }}
          />
          <Button variant="text" label={t('consent.notNow')} onPress={() => router.replace('/login')} />
        </>
      }
    >
      <View style={styles.head}>
        <IconTile icon="shield-checkmark-outline" tone="safe" size={56} />
        <View style={styles.col}>
          <AppText variant="h1" color={colors.text}>
            {t('consent.title')}
          </AppText>
          <AppText variant="secondary" color={colors.muted}>
            {t('consent.subtitle')}
          </AppText>
        </View>
      </View>
      {POINTS.map((p, i) => (
        <Animated.View key={p.text} entering={enterDown(reduceMotion, i, CARD_STAGGER_MS)}>
          <Card row>
            <IconTile icon={p.icon} tone={p.tone} />
            <AppText variant="body" style={styles.col}>
              {t(p.text)}
            </AppText>
          </Card>
        </Animated.View>
      ))}
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  col: { flex: 1 },
});
