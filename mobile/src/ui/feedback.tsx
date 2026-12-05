// Shared, non-technical feedback for error, warning and edge states (redesign, Taha 2026-12-05). Presentation only.
// Colours: warning (amber) for offline, sync failure, validation and "not sure"; danger (red) only for urgency, red flags and SOS.
// Errors are never red. Every banner has an icon and words, never colour alone.
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { AppText } from '../components/AppText';
import { useT } from '../store/settings';
import { BreathingDot, enterDown } from './motion';
import { useIsOffline } from './network';
import { useTheme } from './ThemeProvider';

/** Amber "you're offline" banner. Renders nothing while the phone reports a connection (or cannot tell). */
export function OfflineBanner({ offline: forced, testID = 'offline-banner' }: { offline?: boolean; testID?: string }) {
  const detected = useIsOffline();
  const offline = forced ?? detected;
  const t = useT();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  if (!offline) return null;
  return (
    <Animated.View entering={enterDown(reduceMotion)} testID={testID} accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={[styles.banner, { backgroundColor: colors.cautionTint, borderColor: colors.cautionBorder }]}>
      <Ionicons name="cloud-offline-outline" size={18} color={colors.cautionBase} />
      <AppText variant="secondary" color={colors.caution} style={styles.flex}>{t('ux.offline')}</AppText>
    </Animated.View>
  );
}

/** Amber inline banner for a failed request, with a one-tap Retry. `message` defaults to the plain "couldn't reach the server" line. */
export function RetryBanner({ message, onRetry, busy = false, testID = 'retry-banner' }: { message?: string; onRetry: () => void; busy?: boolean; testID?: string }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View testID={testID} accessibilityRole="alert" style={[styles.banner, { backgroundColor: colors.cautionTint, borderColor: colors.cautionBorder }]}>
      <Ionicons name="alert-circle-outline" size={18} color={colors.cautionBase} />
      <AppText variant="secondary" color={colors.caution} style={styles.flex}>{message ?? t('ux.syncFailed')}</AppText>
      <Pressable onPress={onRetry} disabled={busy} accessibilityRole="button" accessibilityLabel={t('ux.retry')} accessibilityState={{ disabled: busy, busy }}
        hitSlop={8} style={[styles.retry, { borderColor: colors.cautionBase }]}>
        <AppText variant="secondary" color={colors.caution} style={styles.strong}>{busy ? t('ux.syncing') : t('ux.retry')}</AppText>
      </Pressable>
    </View>
  );
}

/** Gentle amber helper callout: what is needed before the patient can go on (no region tapped, no option picked). */
export function HelperCallout({ text, testID = 'helper-callout', icon = 'information-circle-outline' }: { text: string; testID?: string; icon?: keyof typeof Ionicons.glyphMap }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View entering={enterDown(reduceMotion)} testID={testID} accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={[styles.banner, { backgroundColor: colors.cautionTint, borderColor: colors.cautionBorder }]}>
      <Ionicons name={icon} size={18} color={colors.cautionBase} />
      <AppText variant="secondary" color={colors.caution} style={styles.flex}>{text}</AppText>
    </Animated.View>
  );
}

export type SyncState = 'synced' | 'queued' | 'syncing';

/** Small sync status pill with a breathing dot: Synced (green), Queued offline (amber), Syncing (accent). */
export function SyncBadge({ state, testID = 'sync-badge' }: { state: SyncState; testID?: string }) {
  const t = useT();
  const { colors } = useTheme();
  const look = state === 'synced'
    ? { dot: colors.safeBase, fg: colors.safe, bg: colors.safeTint, border: colors.safeBorder, label: t('ux.synced') }
    : state === 'queued'
      ? { dot: colors.cautionBase, fg: colors.caution, bg: colors.cautionTint, border: colors.cautionBorder, label: t('ux.queuedOffline') }
      : { dot: colors.accent, fg: colors.accentText, bg: colors.accentTint, border: colors.line, label: t('ux.syncing') };
  return (
    <View testID={testID} accessible accessibilityLabel={look.label} style={[styles.pill, { backgroundColor: look.bg, borderColor: look.border }]}>
      <BreathingDot color={look.dot} />
      <AppText variant="secondary" color={look.fg} style={styles.strong}>{look.label}</AppText>
    </View>
  );
}

/** The unmistakable privacy boundary on doctor-only content (the ranked differential). */
export function DoctorOnlyBadge({ testID = 'doctor-only-badge' }: { testID?: string }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View testID={testID} accessible accessibilityLabel={t('ux.doctorOnly')} style={[styles.pill, { backgroundColor: colors.aiTint, borderColor: colors.ai }]}>
      <Ionicons name="lock-closed" size={14} color={colors.ai} />
      <AppText variant="secondary" color={colors.ai} style={styles.strong}>{t('ux.doctorOnly')}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1 },
  flex: { flex: 1 },
  strong: { fontWeight: '700' },
  retry: { minHeight: 44, minWidth: 44, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 28, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1 },
});
