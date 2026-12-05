// The qualitative level of a structure that may be involved, as three segments (Taha's decision, 2026-12-05):
// Low fills one, Medium two, High three. No number, no percent, no continuous bar. Screen readers hear the level word only.
// The segments fade in one after another; under reduced motion they are drawn at once.
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import type { Band } from '../../narrowing/config';
import { useTheme } from '../../ui/ThemeProvider';

/** How many of the three segments a level fills. */
export const FILLED: Record<Band, 1 | 2 | 3> = { low: 1, moderate: 2, higher: 3 };
/** Gap between the segments filling in (ms). */
const SEGMENT_STAGGER_MS = 120;

function Segment({ filled, order, color, track }: { filled: boolean; order: number; color: string; track: string }) {
  const reduceMotion = useReducedMotion();
  const o = useSharedValue(reduceMotion || !filled ? 1 : 0);
  useEffect(() => {
    if (reduceMotion || !filled) { o.value = 1; return; }
    o.value = withDelay(order * SEGMENT_STAGGER_MS, withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) }));
  }, [filled, order, reduceMotion, o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <View testID={filled ? 'level-seg-filled' : 'level-seg-empty'} style={[styles.seg, { backgroundColor: track }]}>
      {filled ? <Animated.View style={[styles.fill, { backgroundColor: color }, anim]} /> : null}
    </View>
  );
}

export function LevelMeter({ level, label, delayIndex = 0, testID = 'level-meter' }: { level: Band; label: string; delayIndex?: number; testID?: string }) {
  const { colors } = useTheme();
  const n = FILLED[level];
  return (
    <View testID={testID} accessible accessibilityRole="image" accessibilityLabel={label} style={styles.row}>
      {[0, 1, 2].map((i) => (
        <Segment key={i} filled={i < n} order={delayIndex + i} color={colors.accent} track={colors.track} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4, alignItems: 'center' },
  seg: { width: 22, height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { flex: 1, borderRadius: 4 },
});
