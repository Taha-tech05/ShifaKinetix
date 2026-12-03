import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { I18nManager, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import { useServer } from '../../server/connection';
import { useT } from '../../store/settings';
import { FloatingControl } from '../../ui/FloatingControl';
import { GlassCard } from '../../ui/GlassCard';
import { GradientBackground } from '../../ui/GradientBackground';
import { LanguageMenu } from '../../ui/LanguageMenu';
import { SectionHeader } from '../../ui/SectionHeader';
import { useTheme, useThemePref } from '../../ui/ThemeProvider';
import type { Palette } from '../../ui/theme';

/**
 * Doctor home, laid out like the patient's Home. Only reachable through the doctor RoleGate in the layout. It requests nothing
 * itself and shows no count or activity: it has none to show.
 */
export default function DoctorHome() {
  const { colors, scheme } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const setPref = useThemePref((s) => s.setPref);
  const insets = useSafeAreaInsets();
  const t = useT();
  const identity = useServer((s) => s.identity);
  const signOut = useServer((s) => s.signOut);
  const chevron = I18nManager.isRTL ? 'chevron-back' : 'chevron-forward';
  const cards = [
    { icon: 'mail-open-outline', title: t('sentCases.title'), body: t('sentCases.cardBody'), href: '/doctor/sent' },
    { icon: 'folder-open-outline', title: t('dashboards.casesTitle'), body: t('dashboards.casesBody'), href: '/server/doctor' },
    { icon: 'document-text-outline', title: t('dashboards.auditTitle'), body: t('dashboards.auditBody'), href: '/server/doctor/audit' },
  ] as const;
  const messages = { title: t('dashboards.messagesTitle'), body: t('dashboards.messagesBody'), href: '/doctor/threads' };
  return (
    <View style={styles.root}>
      <GradientBackground />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.body, { paddingTop: insets.top + 8, paddingBottom: 32 + insets.bottom }]}>
        <View style={styles.top}>
          <FloatingControl icon={scheme === 'dark' ? 'sunny-outline' : 'moon-outline'} label={t('profile.theme')}
            onPress={() => setPref(scheme === 'dark' ? 'light' : 'dark')} />
          <View style={styles.grow}>
            <AppText variant="h2" numberOfLines={1} accessibilityRole="header">{t('dashboards.doctorTitle')}</AppText>
            <AppText variant="secondary" color={colors.muted} numberOfLines={2}>
              {t('dashboards.signedInAs', { id: identity?.id ?? '', role: t('dashboards.roleDoctor') })}
            </AppText>
          </View>
          <LanguageMenu />
        </View>
        <View accessibilityRole="alert" style={styles.demo}>
          <AppText variant="secondary" color={colors.text} style={styles.bold}>{t('dashboards.demoNote')}</AppText>
        </View>

        <GlassCard airy onPress={() => router.push(messages.href as never)} accessibilityLabel={messages.title} padding={0} style={styles.hero}>
          <View style={styles.heroBody}>
            <View style={styles.big}>
              <Ionicons name="chatbubbles-outline" size={36} color={colors.accentText} />
            </View>
            <View style={styles.grow}>
              <AppText variant="h3" color={colors.onAccent}>{messages.title}</AppText>
              <AppText variant="secondary" color={colors.onAccent}>{messages.body}</AppText>
            </View>
            <Ionicons name={chevron} size={22} color={colors.onAccent} />
          </View>
        </GlassCard>

        <SectionHeader title={t('home.quickActions')} />
        {cards.map((c) => (
          <GlassCard airy row key={c.href} accessibilityLabel={c.title} onPress={() => router.push(c.href as never)}>
            <View style={styles.disc}>
              <Ionicons name={c.icon} size={22} color={colors.accentText} />
            </View>
            <View style={styles.grow}>
              <AppText variant="bodyStrong" color={colors.text}>{c.title}</AppText>
              <AppText variant="secondary" color={colors.muted}>{c.body}</AppText>
            </View>
            <Ionicons name={chevron} size={20} color={colors.muted} />
          </GlassCard>
        ))}
        <Button variant="outline" label={t('dashboards.signOut')} onPress={() => { void signOut().then(() => router.replace('/login' as never)); }} />
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.page },
  body: { paddingHorizontal: 20, gap: 14 },
  grow: { flex: 1, gap: 2 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  demo: { backgroundColor: colors.cautionTint, borderRadius: 16, padding: 12 },
  bold: { fontWeight: '700' },
  hero: { overflow: 'hidden', backgroundColor: colors.accentFill, borderColor: colors.accentFill, borderWidth: 2, shadowOpacity: 0.3 },
  heroBody: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18 },
  big: { width: 60, height: 60, borderRadius: 22, backgroundColor: colors.onAccent, alignItems: 'center', justifyContent: 'center' },
  disc: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accentTint, alignItems: 'center', justifyContent: 'center' },
});
