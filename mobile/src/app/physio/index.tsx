import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Screen } from '../../components/Screen';
import { useServer } from '../../server/connection';
import { useT } from '../../store/settings';
import { radius, spacing } from '../../theme';
import { useTheme } from '../../ui/ThemeProvider';
import type { Palette } from '../../ui/theme';

/** Physiotherapist home: only an "in development" notice. No data, no requests. Reachable only through the physio RoleGate. */
export default function PhysioHome() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const signOut = useServer((s) => s.signOut);
  return (
    <Screen roleLabel={t('dashboards.rolePhysioLabel')}>
      <View accessibilityRole="alert" style={styles.demo}>
        <AppText variant="secondary" color={colors.text} style={styles.demoText}>{t('dashboards.demoNote')}</AppText>
      </View>
      <AppText variant="h1" color={colors.text} accessibilityRole="header">{t('dashboards.physioTitle')}</AppText>
      <Card>
        <AppText variant="bodyStrong" color={colors.text}>{t('dashboards.physioStatus')}</AppText>
        <AppText variant="secondary" color={colors.muted}>{t('dashboards.physioBody')}</AppText>
      </Card>
      <Button variant="outline" label={t('dashboards.signOut')} onPress={() => { void signOut().then(() => router.replace('/login' as never)); }} />
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  demo: { backgroundColor: colors.cautionTint, borderRadius: radius.card, padding: spacing.md },
  demoText: { fontWeight: '700' },
});
