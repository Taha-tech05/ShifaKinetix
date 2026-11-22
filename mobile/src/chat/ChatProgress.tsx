import { useEffect } from 'react';
import { I18nManager, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useT } from '../store/settings';
import { useTheme } from '../ui/ThemeProvider';
import { font } from '../ui/theme';
import { PROGRESS_MS, duration } from './motion';
import { useReduceMotion } from './useReduceMotion';

/** Progress bar of the chat: the fill animates between steps with scaleX only (a transform), and not at all with reduce motion. */
export function ChatProgress({ value, label, reduceMotion }: { value: number; label?: string; reduceMotion?: boolean }) {
  const { colors } = useTheme();
  const t = useT();
  const phoneReduce = useReduceMotion();
  const reduce = reduceMotion ?? phoneReduce;
  const clamped = Math.max(0, Math.min(1, value));
  const v = useSharedValue(clamped);
  useEffect(() => {
    v.value = withTiming(clamped, { duration: duration(PROGRESS_MS, reduce) });
  }, [clamped, reduce, v]);
  // the fill grows from the reading-direction start (right in Urdu)
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: v.value }] }));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label ?? t('chat.progress')} accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}>
      {label ? <Text style={[font.caption, styles.label, { color: colors.muted }]}>{label}</Text> : null}
      <View style={[styles.track, { backgroundColor: colors.track }]}>
        <Animated.View style={[styles.fill, { backgroundColor: colors.accentFill, transformOrigin: I18nManager.isRTL ? 'right' : 'left' }, fill]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: 4 },
  track: { height: 3, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 3, width: '100%', borderRadius: 2 },
});
