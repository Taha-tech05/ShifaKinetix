import { createElement } from 'react';
import type { ReactNode } from 'react';

// react-native-reanimated stand-in for jest: animated views are plain views, animations resolve at once.
const View = (props: { children?: ReactNode } & Record<string, unknown>) => createElement('Animated.View', props);
const Text = (props: { children?: ReactNode } & Record<string, unknown>) => createElement('Animated.Text', props);
// layout animations (entering/exiting) are plain no-ops in tests
const layoutAnim: Record<string, unknown> = {};
const chain = new Proxy(layoutAnim, { get: (_t, k) => (k === 'then' ? undefined : () => chain) });
export default { View, Text, createAnimatedComponent: <T,>(c: T) => c };
export const FadeIn = chain;
export const FadeInDown = chain;
export const FadeInUp = chain;
export const FadeInRight = chain;
export const Easing = { linear: (x: number) => x, out: (f: unknown) => f, in: (f: unknown) => f, inOut: (f: unknown) => f, cubic: (x: number) => x, ease: (x: number) => x };
export const useSharedValue = <T,>(v: T) => ({ value: v });
export const useAnimatedStyle = (f: () => object) => f();
export const withTiming = <T,>(v: T) => v;
export const withDelay = <T,>(_d: number, v: T) => v;
export const withRepeat = <T,>(v: T) => v;
export const withSequence = <T,>(...v: T[]) => v[v.length - 1];
// additions for the chat UI (src/chat): spring, interpolation, layout transition, runOnJS
export const withSpring = <T,>(v: T) => v;
export const interpolate = (x: number, input: number[], output: number[]) => {
  const i = input.findIndex((n) => x <= n);
  if (i <= 0) return output[0];
  const t = (x - input[i - 1]) / (input[i] - input[i - 1]);
  return output[i - 1] + t * (output[i] - output[i - 1]);
};
export const runOnJS = <A extends unknown[], R>(f: (...a: A) => R) => f;
export const FadeOut = chain;
export const LinearTransition = chain;
export const useReducedMotion = () => false;
