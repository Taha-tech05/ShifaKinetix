import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/AppText';
import { DoctorPage, initials } from '../../../doctor/DoctorPage';
import { LANGUAGES } from '../../../i18n';
import { useServer } from '../../../server/connection';
import { useSettings, useT } from '../../../store/settings';
import { Chip } from '../../../ui/Chip';
import { GlassCard } from '../../../ui/GlassCard';
import { ListRow } from '../../../ui/ListRow';
import { SectionHeader } from '../../../ui/SectionHeader';
import { useTheme, useThemePref } from '../../../ui/ThemeProvider';

const THEME_OPTIONS = [
  { pref: 'system', label: 'profile.themeSystem', icon: 'phone-portrait-outline' },
  { pref: 'light', label: 'profile.themeLight', icon: 'sunny-outline' },
  { pref: 'dark', label: 'profile.themeDark', icon: 'moon-outline' },
] as const;
const LABEL_KEYS = { en: 'language.en', ur: 'language.ur', roman: 'language.roman' } as const;

/** The doctor's profile: who the server says is signed in, language, theme, sign out. */
export default function DoctorProfile() {
  const { colors } = useTheme();
  const t = useT();
  const id = useServer((s) => s.identity?.id) ?? '';
  const signOut = useServer((s) => s.signOut);
  const pref = useThemePref((s) => s.pref);
  const setPref = useThemePref((s) => s.setPref);
  const { language, chooseLanguage, needsRestart } = useSettings();
  return (
    <DoctorPage title={t('profile.title')}>
      <SectionHeader title={t('uxDoctorPages.account')} />
      <GlassCard row>
        <View style={[styles.avatar, { backgroundColor: colors.accentFill }]}><AppText variant="h3" color={colors.onAccent}>{initials(id)}</AppText></View>
        <View style={styles.grow}>
          <AppText variant="h3">{id}</AppText>
          <View style={[styles.role, { backgroundColor: colors.accentTint }]}>
            <AppText variant="secondary" color={colors.accentText} style={styles.bold}>{t('serverUi.roleDoctorChip')}</AppText>
          </View>
        </View>
      </GlassCard>
      <SectionHeader title={t('uxDoctorPages.preferences')} />
      <GlassCard style={styles.group}>
        <AppText variant="bodyStrong">{t('profile.language')}</AppText>
        <View style={styles.chips}>
          {LANGUAGES.map((lang) => <Chip key={lang} label={t(LABEL_KEYS[lang])} selected={language === lang} onPress={() => chooseLanguage(lang)} />)}
        </View>
        {needsRestart ? <AppText variant="secondary" color={colors.muted}>{t('profile.restartNote')}</AppText> : null}
        <View style={[styles.divider, { backgroundColor: colors.line }]} />
        <AppText variant="bodyStrong">{t('profile.theme')}</AppText>
        <View style={styles.chips}>
          {THEME_OPTIONS.map((o) => <Chip key={o.pref} label={t(o.label)} icon={o.icon} selected={pref === o.pref} onPress={() => setPref(o.pref)} />)}
        </View>
      </GlassCard>
      <ListRow icon="log-out-outline" title={t('dashboards.signOut')} onPress={() => { void signOut().then(() => router.replace('/login' as never)); }} />
    </DoctorPage>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, gap: 4 },
  role: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 },
  bold: { fontWeight: '700' },
  group: { gap: 10 },
  divider: { height: 1, marginVertical: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
