import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useT } from '../../store/settings';
import { useTheme } from '../../ui/ThemeProvider';
import { useReduceMotion } from '../useReduceMotion';

interface Props {
  /** The assistant is working on the patient's answer: the orb wobbles and swirls faster and further. Otherwise it drifts slowly. */
  processing?: boolean;
  size?: number;
  reduceMotion?: boolean;
}

/**
 * The assistant's orb: a soft gradient disc that wobbles like a liquid drop (it squashes and stretches while it turns), with a second disc and a
 * small glint orbiting inside it. Built only from the same accent colours as the Send button (accentFill/accentFrom, with onAccent for the inner disc and glint), so it matches and stays visible in light and dark mode. Only transform is animated (rotate, scale, translate), so it costs nothing next
 * to the 3D scene. While the assistant is working it moves faster and further. With reduce motion it is a still disc.
 */
export function AiOrb({ processing = false, size = 40, reduceMotion }: Props) {
  const { colors } = useTheme();
  const t = useT();
  const phoneReduce = useReduceMotion();
  const still = reduceMotion ?? phoneReduce;
  const turn = useSharedValue(0); // 0..360 degrees, round and round
  const sway = useSharedValue(0); // 0..1..0 (squash and stretch)
  const amp = useSharedValue(0.5); // how far it moves: 0.5 at rest, 1 while working

  useEffect(() => {
    if (still) {
      turn.value = 0;
      sway.value = 0;
      amp.value = 0.5;
      return;
    }
    amp.value = withTiming(processing ? 1 : 0.5, { duration: 300 });
    turn.value = withRepeat(withTiming(360, { duration: processing ? 2400 : 6500, easing: Easing.linear }), -1);
    sway.value = withRepeat(withTiming(1, { duration: processing ? 520 : 1300, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [processing, still, turn, sway, amp]);

  const r = size * 0.14; // how far the inner disc and the glint travel
  const outer = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value}deg` }, { scaleX: 1 + 0.12 * amp.value * sway.value }, { scaleY: 1 - 0.12 * amp.value * sway.value }],
  }));
  const inner = useAnimatedStyle(() => {
    const a = (turn.value * 1.7 * Math.PI) / 180;
    return { transform: [{ translateX: r * amp.value * Math.cos(a) }, { translateY: r * amp.value * Math.sin(a) }, { scale: 0.9 + 0.12 * amp.value * sway.value }] };
  });
  const glint = useAnimatedStyle(() => {
    const a = (-turn.value * 2.3 * Math.PI) / 180;
    return { opacity: 0.55 + 0.35 * sway.value, transform: [{ translateX: 1.4 * r * amp.value * Math.cos(a) }, { translateY: 1.4 * r * amp.value * Math.sin(a) }] };
  });
  const half = size * 0.62;
  const dot = size * 0.2;

  return (
    <View
      accessible={processing}
      accessibilityLabel={processing ? t('chat.typing') : undefined}
      accessibilityLiveRegion={processing ? 'polite' : undefined}
      importantForAccessibility={processing ? 'yes' : 'no-hide-descendants'}
      style={{ width: size, height: size }}
    >
      <Animated.View style={[styles.fill, outer]}>
        <LinearGradient colors={[colors.accentFill, colors.accentFrom]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size / 2 }} />
      </Animated.View>
      <View style={styles.center}>
        <Animated.View style={inner}>
          <LinearGradient colors={[colors.onAccent, colors.safe]} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={{ width: half, height: half, borderRadius: half / 2, opacity: 0.3 }} />
        </Animated.View>
      </View>
      <View style={styles.center}>
        <Animated.View style={[{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: colors.onAccent }, glint]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 },
  center: { position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, alignItems: 'center', justifyContent: 'center' },
});
