import { Ionicons } from '@expo/vector-icons';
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

/** Doctor home shell. Only reachable through the doctor RoleGate in the layout. It requests nothing itself. */
export default function DoctorHome() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const identity = useServer((s) => s.identity);
  const signOut = useServer((s) => s.signOut);
  const cards = [
    { icon: 'folder-open-outline', title: t('dashboards.casesTitle'), body: t('dashboards.casesBody'), href: '/server/doctor' },
    { icon: 'mail-open-outline', title: t('sentCases.title'), body: t('sentCases.cardBody'), href: '/doctor/sent' },
    { icon: 'document-text-outline', title: t('dashboards.auditTitle'), body: t('dashboards.auditBody'), href: '/server/doctor/audit' },
    { icon: 'chatbubbles-outline', title: t('dashboards.messagesTitle'), body: t('dashboards.messagesBody'), href: '/doctor/threads' },
  ] as const;
  return (
    <Screen roleLabel={t('dashboards.roleDoctorLabel')}>
      <View accessibilityRole="alert" style={styles.demo}>
        <AppText variant="secondary" color={colors.text} style={styles.demoText}>{t('dashboards.demoNote')}</AppText>
      </View>
      <AppText variant="h1" color={colors.text} accessibilityRole="header">{t('dashboards.doctorTitle')}</AppText>
      <AppText variant="secondary" color={colors.muted}>
        {t('dashboards.signedInAs', { id: identity?.id ?? '', role: t('dashboards.roleDoctor') })}
      </AppText>
      {cards.map((c) => (
        <Card row key={c.href} accessibilityLabel={c.title} onPress={() => router.push(c.href as never)}>
          <Ionicons name={c.icon} size={24} color={colors.accentText} />
          <View style={styles.col}>
            <AppText variant="bodyStrong" color={colors.text}>{c.title}</AppText>
            <AppText variant="secondary" color={colors.muted}>{c.body}</AppText>
          </View>
        </Card>
      ))}
      <Button variant="outline" label={t('dashboards.signOut')} onPress={() => { void signOut().then(() => router.replace('/login' as never)); }} />
    </Screen>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  demo: { backgroundColor: colors.cautionTint, borderRadius: radius.card, padding: spacing.md },
  demoText: { fontWeight: '700' },
  col: { flex: 1, gap: 2 },
});
