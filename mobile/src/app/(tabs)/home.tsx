import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { I18nManager, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../../components/AppText';
import { SosButton } from '../../components/SosButton';
import { StatusChip } from '../../components/StatusChip';
import type { TKey } from '../../i18n';
import { useT } from '../../store/settings';
import { FloatingControl } from '../../ui/FloatingControl';
import { GlassCard } from '../../ui/GlassCard';
import { GradientBackground } from '../../ui/GradientBackground';
import { LanguageMenu } from '../../ui/LanguageMenu';
import { CARD_STAGGER_MS, PressScale, enterDown } from '../../ui/motion';
import { OfflineBanner } from '../../ui/feedback';
import { SectionHeader } from '../../ui/SectionHeader';
import { useTheme, useThemePref } from '../../ui/ThemeProvider';
import type { Palette } from '../../ui/theme';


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
 * search pill, a big overview card, today's care, an upcoming appointment and the Quick Actions tiles.
 * Today's care and the appointment are SAMPLES: the app has no appointments and no doctor activity. Each is marked
 * "Sample only, not real" (restored on Taha's instruction, 2026-12-01). The search narrows the Quick Actions.
 */
export default function Home() {
  const { colors, scheme } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const setPref = useThemePref((s) => s.setPref);
  const insets = useSafeAreaInsets();
  // cards spring in one after the other, top to bottom; the phone's reduce-motion setting turns this off
  const reduceMotion = useReducedMotion();
  const enter = (i: number) => enterDown(reduceMotion, i, CARD_STAGGER_MS);
  const t = useT();
  const chevron = I18nManager.isRTL ? 'chevron-back' : 'chevron-forward';
  const [query, setQuery] = useState('');
  const wanted = query.trim().toLowerCase();
  const tiles = wanted ? TILES.filter((tile) => t(tile.label).toLowerCase().includes(wanted)) : TILES;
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
        <OfflineBanner />

        <Animated.View entering={enter(1)}>
          <GlassCard airy row padding={0} style={styles.search}>
            <TextInput accessibilityLabel={t('home.searchPlaceholder')} placeholder={t('home.searchPlaceholder')}
              placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} returnKeyType="search"
              style={[styles.grow, styles.searchText, { color: colors.text }]} />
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

        <Animated.View entering={enter(3)}>
          <GlassCard airy row>
            <View style={styles.disc}>
              <Ionicons name="pulse" size={22} color={colors.accentText} />
            </View>
            <View style={styles.grow}>
              <AppText variant="bodyStrong">{t('home.todaysCare')}</AppText>
              <AppText variant="secondary" color={colors.muted}>{t('home.todaysCareBody')}</AppText>
              <AppText variant="secondary" color={colors.caution} style={styles.bold}>{t('home.sample')}</AppText>
            </View>
            <StatusChip status="unknown" label={t('home.inReview')} />
          </GlassCard>
        </Animated.View>

        <SectionHeader title={t('home.upcoming')} actionLabel={t('home.seeAll')} onAction={() => router.push('/my-care')} />
        <Animated.View entering={enter(4)}>
          <GlassCard airy row onPress={() => router.push('/book')}
            accessibilityLabel={`${t('home.sample')}. ${t('home.upcomingDoctor')}, ${t('home.upcomingWhen')}`}>
            <View style={styles.avatar}>
              <AppText variant="bodyStrong" color={colors.onAccent}>DA</AppText>
            </View>
            <View style={styles.grow}>
              <AppText variant="bodyStrong">{t('home.upcomingDoctor')}</AppText>
              <AppText variant="secondary" color={colors.muted}>{t('home.upcomingKind')}</AppText>
              <View style={styles.when}>
                <Ionicons name="calendar-outline" size={16} color={colors.accentText} />
                <AppText variant="secondary" color={colors.accentText} style={styles.bold}>{t('home.upcomingWhen')}</AppText>
              </View>
              <AppText variant="secondary" color={colors.caution} style={styles.bold}>{t('home.sample')}</AppText>
            </View>
            <Ionicons name={chevron} size={20} color={colors.muted} />
          </GlassCard>
        </Animated.View>

        <SectionHeader title={t('home.quickActions')} />
        {tiles.length === 0 ? <AppText variant="secondary" color={colors.muted}>{t('home.noMatch')}</AppText> : null}
        <Animated.View entering={enter(5)} style={styles.tiles}>
          {tiles.map((tile) => (
            <View key={tile.label} style={styles.grow}>
            <PressScale
              accessibilityRole="button"
              accessibilityLabel={tile.href === '/book' ? `${t(tile.label)}, ${t('home.notInDemo')}` : t(tile.label)}
              onPress={() => router.push(tile.href as never)}
              style={styles.tile}
            >
              <View style={styles.tileIcon}>
                <Ionicons name={tile.icon} size={24} color={colors.accentText} />
              </View>
              <AppText variant="secondary" style={styles.tileLabel} numberOfLines={1}>
                {t(tile.label)}
              </AppText>
              {tile.href === '/book' ? <AppText variant="secondary" color={colors.muted} style={styles.tileLabel}>{t('home.notInDemo')}</AppText> : null}
            </PressScale>
            </View>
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
    searchText: { marginStart: 20, minHeight: 48, fontSize: 16 },
    searchIcon: { marginEnd: 20 },
    disc: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accentTint, alignItems: 'center', justifyContent: 'center' },
    avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accentFill, alignItems: 'center', justifyContent: 'center' },
    when: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
    overview: {
      overflow: 'hidden',
      backgroundColor: colors.accentFill,
      borderColor: colors.accentFill,
      borderWidth: 1,
      shadowOpacity: 0.18,
    },
    cardHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingVertical: 12,
      borderBottomWidth: 1,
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
      backgroundColor: colors.cardFill,
      borderWidth: 1,
      borderColor: colors.line,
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
