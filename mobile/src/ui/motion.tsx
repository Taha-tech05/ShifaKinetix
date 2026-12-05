// Shared motion primitives for the redesign (Taha's decision, 2026-12-05). Presentation only: nothing here reads or changes
// a clinical value. Every animation runs on the UI thread through react-native-reanimated and is skipped under reduced motion.
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { PressableProps, StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from './ThemeProvider';

/** The one spring for the morphing sheet and other surface moves. */
export const SHEET_SPRING = { damping: 22, stiffness: 180 } as const;
/** Gap between staggered quick-reply chips (ms). */
export const CHIP_STAGGER_MS = 50;
/** Gap between staggered cards (ms). */
export const CARD_STAGGER_MS = 80;
/** Duration of an indicator bar filling from 0 to its value (ms). */
export const BAR_MS = 450;

/**
 * Entering animation for a new chat bubble, callout or card: a soft spring up from below.
 * `index` staggers siblings by `stagger` ms. Undefined under reduced motion (no entering animation).
 */
export function enterDown(reduceMotion: boolean, index = 0, stagger = CHIP_STAGGER_MS) {
  if (reduceMotion) return undefined;
  const base = FadeInDown.springify().damping(18);
  return index > 0 ? base.delay(index * stagger) : base;
}

type PressScaleProps = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; children?: ReactNode; scaleTo?: number };

/** A Pressable that dips to 0.97 while held. Keeps every Pressable prop (labels, roles, testIDs, onPress). */
export function PressScale({ style, children, scaleTo = 0.97, onPressIn, onPressOut, ...rest }: PressScaleProps) {
  const reduceMotion = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  const target = pressed && !reduceMotion ? scaleTo : 1;
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: target === 1 ? withSpring(1, SHEET_SPRING) : withTiming(target, { duration: 90 }) }] }), [target]);
  return (
    <Pressable
      {...rest}
      onPressIn={(e) => { setPressed(true); onPressIn?.(e); }}
      onPressOut={(e) => { setPressed(false); onPressOut?.(e); }}
    >
      <Animated.View style={[style, anim]}>{children}</Animated.View>
    </Pressable>
  );
}

/**
 * A concentric pulsing ring around a small orb (the "checking your answers" cue next to the assistant header).
 * `active` false shows only the still orb. Purely visual: it never waits on or delays the gate.
 */
export function PulseOrb({ active, size = 12, color, testID }: { active: boolean; size?: number; color?: string; testID?: string }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const tint = color ?? colors.accent;
  const p = useSharedValue(0);
  useEffect(() => {
    if (active && !reduceMotion) p.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }), -1, false);
    else p.value = withTiming(0, { duration: 150 });
  }, [active, reduceMotion, p]);
  const ring = useAnimatedStyle(() => ({ opacity: active ? 0.6 * (1 - p.value) : 0, transform: [{ scale: 1 + 0.35 * p.value }] }));
  return (
    <View testID={testID} style={{ width: size * 2, height: size * 2, alignItems: 'center', justifyContent: 'center' }} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size, borderWidth: 2, borderColor: tint }, ring]} />
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: tint }} />
    </View>
  );
}

/**
 * A crisp horizontal shake when `trigger` turns true (a red flag or an urgent level came in). Returns an animated style.
 * Optionally fires the guarded "error" haptic once. Reduced motion: no shake, the colour change alone carries the message.
 */
export function useShake(trigger: boolean, haptic = true) {
  const reduceMotion = useReducedMotion();
  const x = useSharedValue(0);
  useEffect(() => {
    if (!trigger) return;
    if (haptic) void dangerHaptic();
    if (reduceMotion) return;
    x.value = withSequence(
      withTiming(-6, { duration: 50 }), withTiming(6, { duration: 60 }), withTiming(-4, { duration: 60 }),
      withTiming(4, { duration: 60 }), withTiming(0, { duration: 50 }),
    );
  }, [trigger, reduceMotion, haptic, x]);
  return useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
}

/**
 * An indicator bar that fills from 0 to `value` (0..1) over 450 ms, after `delay` ms. For doctor-side evidence strength only:
 * patient screens never show a numeric bar for a muscle or a condition.
 */
export function AnimatedBar({ value, color, track, delay = 0, height = 6, testID }: { value: number; color?: string; track?: string; delay?: number; height?: number; testID?: string }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const w = useSharedValue(reduceMotion ? clamped : 0);
  useEffect(() => {
    w.value = reduceMotion ? clamped : withDelay(delay, withTiming(clamped, { duration: BAR_MS, easing: Easing.out(Easing.cubic) }));
  }, [clamped, delay, reduceMotion, w]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View testID={testID} style={{ height, borderRadius: height / 2, backgroundColor: track ?? colors.track, overflow: 'hidden' }} importantForAccessibility="no-hide-descendants">
      <Animated.View style={[{ height, borderRadius: height / 2, backgroundColor: color ?? colors.accent }, fill]} />
    </View>
  );
}

/** A clean 3-line shimmer while text (the optional write-up) is loading. */
export function SkeletonLines({ lines = 3, testID, label }: { lines?: number; testID?: string; label?: string }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const o = useSharedValue(0.55);
  useEffect(() => {
    if (!reduceMotion) o.value = withRepeat(withTiming(1, { duration: 750, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [reduceMotion, o]);
  const pulse = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View testID={testID} accessible accessibilityRole="progressbar" accessibilityLabel={label} style={[{ gap: 8 }, pulse]}>
      {Array.from({ length: lines }, (_, i) => (
        <View key={i} style={{ height: 12, borderRadius: 6, backgroundColor: colors.track, width: i === lines - 1 ? '60%' : '100%' }} />
      ))}
    </Animated.View>
  );
}

/** A small dot that breathes gently (sync status). */
export function BreathingDot({ color, size = 8 }: { color: string; size?: number }) {
  const reduceMotion = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (!reduceMotion) o.value = withRepeat(withTiming(0.35, { duration: 1200, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [reduceMotion, o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View importantForAccessibility="no" style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }, anim]} />;
}

/**
 * The guarded "error" haptic for a red flag. Never throws: no module, web, or a device without haptics simply does nothing.
 * Loaded lazily so tests and web do not need the native module.
 */
export async function dangerHaptic(): Promise<void> {
  await withHaptics((h) => h.notificationAsync(h.NotificationFeedbackType.Error));
}

/** A light tick when an answer chip or option is tapped. Guarded like dangerHaptic. */
export async function tapHaptic(): Promise<void> {
  await withHaptics((h) => h.selectionAsync());
}

/** A light bump when a message or answer is sent. Guarded like dangerHaptic. */
export async function sendHaptic(): Promise<void> {
  await withHaptics((h) => h.impactAsync(h.ImpactFeedbackStyle.Light));
}

/** A soft success pulse when something completes (e.g. the result is ready). Guarded like dangerHaptic. */
export async function successHaptic(): Promise<void> {
  await withHaptics((h) => h.notificationAsync(h.NotificationFeedbackType.Success));
}

async function withHaptics(run: (h: typeof import('expo-haptics')) => Promise<unknown>): Promise<void> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    await run(require('expo-haptics') as typeof import('expo-haptics'));
  } catch {
    // haptics are optional: no module, web, or a device without haptics simply does nothing
  }
}
