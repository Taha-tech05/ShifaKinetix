import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../components/AppText';
import { useServer } from '../server/connection';
import { useT } from '../store/settings';
import { OfflineBanner } from '../ui/feedback';
import { FloatingControl } from '../ui/FloatingControl';
import { GradientBackground } from '../ui/GradientBackground';
import { LanguageMenu } from '../ui/LanguageMenu';
import { useTheme, useThemePref } from '../ui/ThemeProvider';
import type { Palette } from '../ui/theme';

/** Two letters for a round avatar. */
export const initials = (label: string) => label.split(/[\s_-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '?';

/** Top of every doctor tab, as the patient's home: avatar with initials, greeting and a small role chip, theme and language buttons. */
export function DoctorHeader() {
  const { colors, scheme } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const setPref = useThemePref((s) => s.setPref);
  const t = useT();
  const id = useServer((s) => s.identity?.id) ?? '';
  return (
    <View style={styles.top}>
      <View accessible accessibilityLabel={id} style={styles.avatar}>
        <AppText variant="bodyStrong" color={colors.onAccent}>{initials(id)}</AppText>
      </View>
      <View style={styles.grow}>
        <AppText variant="h3" numberOfLines={1} accessibilityRole="header">{t('home.hello', { name: id })}</AppText>
        <View style={styles.chip}><AppText variant="secondary" color={colors.accentText} style={styles.bold}>{t('serverUi.roleDoctorChip')}</AppText></View>
      </View>
      <FloatingControl icon={scheme === 'dark' ? 'sunny-outline' : 'moon-outline'} label={t('profile.theme')} onPress={() => setPref(scheme === 'dark' ? 'light' : 'dark')} />
      <LanguageMenu />
    </View>
  );
}

/**
 * A doctor tab: gradient background, the doctor header, a scrolling body that leaves room for the floating bottom bar (so nothing
 * sits under it), and optional pull-to-refresh. The demo notice stays on the screen.
 */
export function DoctorPage({ title, children, refreshing, onRefresh }: { title?: string; children: React.ReactNode; refreshing?: boolean; onRefresh?: () => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const t = useT();
  return (
    <View style={styles.root}>
      <GradientBackground />
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.accentFill} /> : undefined}
        contentContainerStyle={[styles.body, { paddingTop: insets.top + 8, paddingBottom: 120 + insets.bottom }]}>
        <DoctorHeader />
        <View accessibilityRole="alert" style={styles.demo}>
          <Ionicons name="information-circle-outline" size={18} color={colors.cautionBase} />
          <AppText variant="secondary" color={colors.caution} style={[styles.bold, styles.grow]}>{t('dashboards.demoNote')}</AppText>
        </View>
        <OfflineBanner />
        {title ? <AppText variant="h2" accessibilityRole="header">{title}</AppText> : null}
        {children}
      </ScrollView>
    </View>
  );
}

/** Names of the cases the doctor has opened, so the report and the chat can say who it is (the report itself carries no name). */
const names = new Map<string, string>();
export const caseName = (id: string): string | null => names.get(id) ?? null;

export const openCase = (id: string, name?: string | null) => {
  if (name) names.set(id, name);
  useServer.getState().setLookupId(id);
  router.push('/server/doctor/report' as never);
};

const makeStyles = (colors: Palette) => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.page },
  body: { paddingHorizontal: 20, gap: 14 },
  grow: { flex: 1, gap: 2 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.accentFill, alignItems: 'center', justifyContent: 'center' },
  chip: { alignSelf: 'flex-start', backgroundColor: colors.accentTint, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  bold: { fontWeight: '700' },
  demo: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.cautionTint, borderColor: colors.cautionBorder, borderWidth: 1, borderRadius: 16, padding: 12 },
});
