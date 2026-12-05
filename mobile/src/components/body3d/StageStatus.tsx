// Loading and failure states of the 3D stage (redesign, Taha 2026-12-05). Presentation only: never a blank canvas.
// Loading: a body-shaped skeleton with a shimmer and "Loading the 3D body…", plus "taking longer" after a while.
// Failed: a solid card with what happened, what the patient can do, and "Reload 3D View". Neutral/amber tokens, never red.
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { AppText } from '../AppText';
import { useT } from '../../store/settings';
import { useTheme } from '../../ui/ThemeProvider';
import { SkeletonLines } from '../../ui/motion';

/** After this long still loading, the stage says it is taking longer than usual. */
export const SLOW_3D_MS = 8000;

/** Fills its parent: a soft body silhouette skeleton with the loading line (and the "slow" line after SLOW_3D_MS). */
export function StageLoading({ compact = false, style }: { compact?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useT();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  return (
    <View style={[styles.fill, style]} pointerEvents="none" testID="stage-loading">
      {compact ? null : (
        <View style={styles.figure} importantForAccessibility="no-hide-descendants">
          <View style={[styles.head, { backgroundColor: colors.track }]} />
          <View style={[styles.torso, { backgroundColor: colors.track }]} />
        </View>
      )}
      <View style={styles.lines}>
        <SkeletonLines lines={compact ? 2 : 3} label={t('ux.loading3d')} />
      </View>
      <AppText variant="secondary" color={colors.muted} accessibilityLiveRegion="polite">
        {t('ux.loading3d')}
      </AppText>
      {/* the "taking longer" line appears after SLOW_3D_MS on the UI thread (no JS timer or state, so nothing fires after unmount) */}
      <Animated.View entering={FadeIn.delay(SLOW_3D_MS).duration(reduceMotion ? 1 : 300)} testID="stage-slow">
        <AppText variant="secondary" color={colors.muted}>{t('ux.slow3d')}</AppText>
      </Animated.View>
    </View>
  );
}

/**
 * Solid fallback card when the 3D body did not load. `detail` replaces the default body line (for example "choose from the list").
 * `onReload` absent (3D switched off for this build) hides the button.
 */
export function StageFallback({ onReload, detail, style }: { onReload?: () => void; detail?: string; style?: StyleProp<ViewStyle> }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View testID="stage-fallback" accessibilityRole="alert"
      style={[styles.card, { backgroundColor: colors.cardFill, borderColor: colors.cautionBorder }, style]}>
      <View style={styles.row}>
        <Ionicons name="cube-outline" size={20} color={colors.cautionBase} />
        <AppText variant="bodyStrong" color={colors.text} style={styles.flex}>{t('ux.failed3dTitle')}</AppText>
      </View>
      <AppText variant="secondary" color={colors.muted}>{detail ?? t('ux.failed3dBody')}</AppText>
      {onReload ? (
        <Pressable onPress={onReload} accessibilityRole="button" accessibilityLabel={t('ux.reload3d')} hitSlop={6}
          style={[styles.reload, { borderColor: colors.accentFill, backgroundColor: colors.accentTint }]}>
          <Ionicons name="refresh" size={18} color={colors.accentText} />
          <AppText variant="secondary" color={colors.accentText} style={styles.bold}>{t('ux.reload3d')}</AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { ...(StyleSheet.absoluteFill as object), alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  figure: { alignItems: 'center', gap: 8, opacity: 0.7 },
  head: { width: 44, height: 44, borderRadius: 22 },
  torso: { width: 96, height: 150, borderTopLeftRadius: 40, borderTopRightRadius: 40, borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  lines: { width: '60%', maxWidth: 240 },
  card: { gap: 8, padding: 16, borderRadius: 20, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  reload: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1 },
  bold: { fontWeight: '700' },
});
