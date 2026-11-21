import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useT } from '../../store/settings';
import { useTheme } from '../../ui/ThemeProvider';
import { useReduceMotion } from '../useReduceMotion';

interface Props {
  /** The assistant is working on the patient's answer: the orb turns faster and breathes. Otherwise it drifts slowly. */
  processing?: boolean;
  size?: number;
  reduceMotion?: boolean;
}

/**
 * The assistant's orb: two soft gradient discs that turn against each other, built only from theme colours (accent and AI). It sits at the
 * end of the message box, and while the assistant is working on an answer it animates. Only transform and opacity are animated (rotate,
 * scale), so it costs nothing next to the 3D scene. With reduce motion it is a still disc.
 */
export function AiOrb({ processing = false, size = 40, reduceMotion }: Props) {
  const { colors } = useTheme();
  const t = useT();
  const phoneReduce = useReduceMotion();
  const still = reduceMotion ?? phoneReduce;
  const turn = useSharedValue(0);
  const breathe = useSharedValue(0);

  useEffect(() => {
    if (still) {
      turn.value = 0;
      breathe.value = 0;
      return;
    }
    turn.value = withRepeat(withTiming(360, { duration: processing ? 2200 : 9000, easing: Easing.linear }), -1);
    breathe.value = processing ? withRepeat(withSequence(withTiming(1, { duration: 650 }), withTiming(0, { duration: 650 })), -1) : withTiming(0, { duration: 300 });
  }, [processing, still, turn, breathe]);

  const outer = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }, { scale: 1 + 0.08 * breathe.value }] }));
  const inner = useAnimatedStyle(() => ({ opacity: 0.75 + 0.25 * breathe.value, transform: [{ rotate: `${-1.6 * turn.value}deg` }, { scale: 0.92 - 0.06 * breathe.value }] }));
  const half = size * 0.62;

  return (
    <View
      accessible={processing}
      accessibilityLabel={processing ? t('chat.typing') : undefined}
      accessibilityLiveRegion={processing ? 'polite' : undefined}
      importantForAccessibility={processing ? 'yes' : 'no-hide-descendants'}
      style={{ width: size, height: size }}
    >
      <Animated.View style={[styles.fill, outer]}>
        <LinearGradient colors={[colors.accentFrom, colors.ai]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size / 2 }} />
      </Animated.View>
      <Animated.View style={[styles.center, inner]}>
        <LinearGradient colors={[colors.ai, colors.accentFrom]} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ width: half, height: half, borderRadius: half / 2 }} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 },
  center: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, alignItems: 'center', justifyContent: 'center' },
});
