import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { I18nManager, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../components/AppText';
import { SosButton } from '../../components/SosButton';
import type { TKey } from '../../i18n';
import { useT } from '../../store/settings';
import { FloatingControl } from '../../ui/FloatingControl';
import { GlassCard } from '../../ui/GlassCard';
import { GradientBackground } from '../../ui/GradientBackground';
import { LanguageMenu } from '../../ui/LanguageMenu';
import { SectionHeader } from '../../ui/SectionHeader';
import { useTheme, useThemePref } from '../../ui/ThemeProvider';
import type { Palette } from '../../ui/theme';

/** Cards ease in one after the other, top to bottom. The phone's reduce-motion setting turns this off. */
const enter = (i: number) => FadeInDown.delay(i * 70).duration(380);

const TILES: {
  icon: keyof typeof Ionicons.glyphMap;
  label: TKey;
  href: string;
}[] = [
  { icon: 'people-outline', label: 'home.chipDoctors', href: '/book' },
  { icon: 'heart-outline', label: 'home.chipPhysio', href: '/book' },
  {
    icon: 'document-text-outline',
    label: 'home.chipRecords',
    href: '/my-care',
  },
  { icon: 'barbell-outline', label: 'home.chipExercises', href: '/exercises' },
];

/**
 * Home, laid out like the "Dashboard" of the light reference: title row with the round control and the bell-sized actions,
 * search pill, a big overview card and the Quick Actions tiles.
 * No appointment or doctor activity is shown: the app has neither, and a made-up one would tell the patient something false.
 */
export default function Home() {
  const { colors, scheme } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const setPref = useThemePref((s) => s.setPref);
  const insets = useSafeAreaInsets();
  const t = useT();
  return (
    <View style={styles.root}>
      <GradientBackground />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.body, { paddingBottom: 130 + insets.bottom }]}>
        <View style={styles.top}>
          <FloatingControl
            icon={scheme === 'dark' ? 'sunny-outline' : 'moon-outline'}
            label={t('profile.theme')}
            onPress={() => setPref(scheme === 'dark' ? 'light' : 'dark')}
          />
          <View style={styles.grow}>
            <AppText variant="h2" numberOfLines={1} accessibilityRole="header">
              {t('home.demoName')}
            </AppText>
            <AppText variant="secondary" color={colors.muted} numberOfLines={1}>
              {t('home.hello', { name: t('home.demoName') })}
            </AppText>
          </View>
          <LanguageMenu />
          <SosButton />
        </View>

        <Animated.View entering={enter(1)}>
          <GlassCard airy row padding={0} style={styles.search} accessibilityLabel={t('home.searchPlaceholder')}>
            <AppText variant="body" color={colors.muted} style={[styles.grow, styles.searchText]} numberOfLines={1}>
              {t('home.searchPlaceholder')}
            </AppText>
            <Ionicons name="search" size={22} color={colors.muted} style={styles.searchIcon} />
          </GlassCard>
        </Animated.View>

        <Animated.View entering={enter(2)}>
          <GlassCard airy onPress={() => router.push('/report/intro')} accessibilityLabel={t('home.tileReport')} padding={0} style={styles.overview}>
            <View style={[styles.cardHead, { borderBottomColor: colors.onAccent + '33' }]}>
              <AppText variant="bodyStrong" color={colors.onAccent}>
                {t('home.tileReport')}
              </AppText>
              <AppText variant="secondary" color={colors.onAccent} style={styles.bold}>
                {t('intro.start')}
              </AppText>
            </View>
            <View style={styles.overviewBody}>
              <View style={styles.big}>
                <Ionicons name="body-outline" size={40} color={colors.accentText} />
              </View>
              <View style={styles.grow}>
                <AppText variant="secondary" color={colors.onAccent}>
                  {t('intro.title')}
                </AppText>
                <AppText variant="h3" color={colors.onAccent}>
                  {t('intro.time')}
                </AppText>
              </View>
              <View style={styles.go}>
                <Ionicons name={I18nManager.isRTL ? 'arrow-back' : 'arrow-forward'} size={20} color={colors.accentText} />
              </View>
            </View>
          </GlassCard>
        </Animated.View>

        <SectionHeader title={t('home.quickActions')} />
        <Animated.View entering={enter(3)} style={styles.tiles}>
          {TILES.map((tile) => (
            <Pressable
              key={tile.label}
              accessibilityRole="button"
              accessibilityLabel={t(tile.label)}
              onPress={() => router.push(tile.href as never)}
              style={styles.tile}
            >
              <View style={styles.tileIcon}>
                <Ionicons name={tile.icon} size={24} color={colors.accentText} />
              </View>
              <AppText variant="secondary" style={styles.tileLabel} numberOfLines={1}>
                {t(tile.label)}
              </AppText>
            </Pressable>
          ))}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.page },
    body: { paddingHorizontal: 20, paddingTop: 8, gap: 14 },
    grow: { flex: 1 },
    top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    search: { height: 56, borderRadius: 28 },
    searchText: { marginStart: 20 },
    searchIcon: { marginEnd: 20 },
    overview: {
      overflow: 'hidden',
      backgroundColor: colors.accentFill,
      borderColor: colors.accentFill,
      borderWidth: 2,
      shadowOpacity: 0.3,
    },
    cardHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingVertical: 12,
      borderBottomWidth: 1,
      backgroundColor: 'rgba(0,0,0,0.12)',
    },
    overviewBody: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 14,
      padding: 18,
    },
    big: {
      width: 60,
      height: 60,
      borderRadius: 22,
      backgroundColor: colors.onAccent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    go: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.onAccent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bold: { fontWeight: '700' },
    tiles: { flexDirection: 'row', gap: 10 },
    tile: {
      flex: 1,
      alignItems: 'center',
      gap: 8,
      minHeight: 96,
      paddingVertical: 12,
      paddingHorizontal: 4,
      borderRadius: 22,
      backgroundColor: colors.dashFill,
      borderWidth: 1,
      borderColor: colors.glassBorder,
    },
    tileIcon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.accentTint,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tileLabel: { fontWeight: '600', textAlign: 'center' },
  });
