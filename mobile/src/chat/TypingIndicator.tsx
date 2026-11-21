import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useT } from '../store/settings';
import { useTheme } from '../ui/ThemeProvider';
import { DOT_PULSE_MS } from './motion';
import { useReduceMotion } from './useReduceMotion';

function Dot({ index, still }: { index: number; still: boolean }) {
  const { colors } = useTheme();
  const v = useSharedValue(0.35);
  useEffect(() => {
    if (still) return;
    v.value = withDelay(index * 160, withRepeat(withSequence(withTiming(1, { duration: DOT_PULSE_MS }), withTiming(0.35, { duration: DOT_PULSE_MS })), -1));
  }, [index, still, v]);
  // opacity and a small scale only
  const style = useAnimatedStyle(() => ({ opacity: still ? 0.7 : v.value, transform: [{ scale: still ? 1 : 0.8 + 0.2 * v.value }] }));
  return <Animated.View style={[styles.dot, { backgroundColor: colors.muted }, style]} />;
}

/** Three pulsing dots in an assistant bubble, shown for 300-600 ms before a normal question. Static with reduce motion. */
export function TypingIndicator({ reduceMotion }: { reduceMotion?: boolean }) {
  const { colors } = useTheme();
  const t = useT();
  const phoneReduce = useReduceMotion();
  const still = reduceMotion ?? phoneReduce;
  return (
    <View style={styles.row}>
      <View
        accessible
        accessibilityLabel={t('chat.typing')}
        accessibilityLiveRegion="polite"
        style={[styles.bubble, { backgroundColor: colors.bubble, borderColor: colors.glassBorder }]}
      >
        {[0, 1, 2].map((i) => (
          <Dot key={i} index={i} still={still} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'flex-start' },
  bubble: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 22, borderBottomStartRadius: 6, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 16 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
