import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { ComponentRef, RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useT } from '../store/settings';
import { SHEET_SPRING, useShake } from './motion';
import { useTheme } from './ThemeProvider';
import { corner } from './theme';

/**
 * Sizes of the chat sheet. The sheet can be left at ANY height between "min" and "expanded": drag the handle and it stays where it is let go.
 * Named heights, used by the automation and by a tap on the handle:
 *  - min: only the drag handle (the model alone is visible)
 *  - peek: low, used for movement steps (a fraction of the screen)
 *  - compressed ("fit"): just tall enough to show the current question and its answer options at one glance
 *  - expanded: up to just below the top controls (the body is covered)
 * SNAPS holds the fixed sizes.
 */
export const SNAPS = { min: 40, peek: 0.18, fitMin: 0.4, fitMax: 0.5 } as const;
export type SnapName = 'min' | 'peek' | 'compressed' | 'expanded' | 'free';

export interface GlassSheetHandle {
  /** Move the sheet from code (automation). The change is not reported as the user's. `slow`: over COVER_MS, eased. */
  snapTo: (snap: Exclude<SnapName, 'free'>, options?: { slow?: boolean }) => void;
}

interface Props {
  /** Height of the area the sheet may use (the whole screen) and the space the top controls keep above the expanded sheet. */
  screenHeight: number;
  topInset: number;
  /** Height of the current question with its answer options, so the "fit" height can show it at one glance. */
  fitContent?: number;
  /** Peek is only allowed for movement steps. The handle-only "min" is always allowed. */
  allowPeek?: boolean;
  /** No handle, no dragging: the sheet is simply as tall as it may be (the red-flag questions and the red-flag state). */
  fullScreen?: boolean;
  /** Called when the sheet settles. `byUser` is false for moves made through snapTo. `height` is in px. */
  onSettle?: (snap: SnapName, byUser: boolean, height: number) => void;
  /** Called when the "fit" height changes (a new question): the automation can move the sheet to it. */
  onFitChange?: (fit: number) => void;
  /** The user touched the handle: automation stops for this step. */
  onUserInteract?: () => void;
  reduceMotion?: boolean;
  /** Grow slowly to the full height and stay there (the final report). The sheet does this itself: no step automation can skip it. */
  cover?: boolean;
  /** Unused since the redesign (the sheet is solid, no blur). Kept so older callers still type-check. */
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  /** Red-flag state: a crimson top edge and one short shake as it comes in. */
  alert?: boolean;
  /** The answers stayed unclear: a calm amber top edge (never red). */
  caution?: boolean;
  /** Pinned under the handle. */
  header?: React.ReactNode;
  children: React.ReactNode;
}

const HANDLE = 36;
/** Top corner radius of the sheet when it is expanded (the full report). */
const EXPANDED_RADIUS = 12;
/**
 * One glide for every phase change of the sheet (red-flag questions -> the body and the muscle questions, the compressed stage -> the final
 * report): 520 ms, ease in and out (cubic), so the sheet visibly glides instead of snapping while the 3D view re-centres above it.
 */
export const PHASE_MS = 520;
export const PHASE_EASING = Easing.inOut(Easing.cubic);
/** How long the sheet takes to shrink from full screen to its fit height when the body appears. */
export const OPEN_MS = PHASE_MS;
/** How long the final report's sheet takes to grow over the body. */
export const COVER_MS = PHASE_MS;
/** The final report opens to this share of the screen (Taha, 2026-12-05), never above the top controls (Back, SOS stay reachable). */
export const REPORT_HEIGHT = 0.92;

/**
 * The chat sheet. It is always anchored to the bottom edge: only its HEIGHT changes, so it can never float, move sideways or leave a gap.
 * Redesign (Taha, 2026-12-05): a solid surface (no glass) with a 1px top border, 28pt top corners that ease to 12pt when the sheet is
 * expanded, and a soft upward shadow. Phase changes glide (520 ms, ease in-out cubic); other snaps and drags move on a spring. The red-flag state turns the edge crimson with one short shake.
 */
export const GlassSheet = forwardRef<GlassSheetHandle, Props>(function GlassSheet(
  { screenHeight, topInset, fitContent = 0, allowPeek = false, fullScreen = false, onSettle, onFitChange, onUserInteract, reduceMotion = false, alert = false, caution = false, cover = false, header, children },
  ref,
) {
  const { colors } = useTheme();
  const t = useT();
  // the red-flag state: one crisp shake (and the guarded haptic) as it comes in; the colour change alone carries it under reduced motion
  const shake = useShake(alert);
  const [headerH, setHeaderH] = useState(0);
  const expanded = Math.max(0, screenHeight - topInset);
  // "fit": the handle, the header and the current question with its options, never lower than 40% or higher than 50% of the screen
  const fit = useMemo(() => {
    const want = HANDLE + headerH + fitContent + 24;
    const lo = Math.round(screenHeight * SNAPS.fitMin);
    const hi = Math.round(screenHeight * SNAPS.fitMax);
    return fitContent > 0 ? Math.round(Math.min(hi, Math.max(lo, want))) : lo;
  }, [screenHeight, headerH, fitContent]);
  const heights = useMemo(() => ({ min: SNAPS.min, peek: Math.round(screenHeight * SNAPS.peek), compressed: fit, expanded }), [screenHeight, fit, expanded]);
  // the final report: 92% of the screen, capped so the top controls (Back, SOS) are never covered
  const report = Math.min(expanded, Math.round(screenHeight * REPORT_HEIGHT));
  const h = useSharedValue(fullScreen ? expanded : fit);
  const dragStart = useSharedValue(0);
  const duration = reduceMotion ? 0 : 240;
  // the latest onSettle, without restarting a glide when it changes
  const settleRef = useRef(onSettle);
  settleRef.current = onSettle;
  const settledAs = useCallback((snap: SnapName, target: number) => settleRef.current?.(snap, false, target), []);
  // leaving the full-screen state (red-flag questions -> body): the target is set at once, the sheet glides down so the body shows
  const openingUntil = useRef(0);
  const openingTarget = useRef(-1);
  const wasFull = useRef(fullScreen);
  useEffect(() => {
    if (wasFull.current && !fullScreen) {
      openingUntil.current = Date.now() + OPEN_MS + 150;
      openingTarget.current = fit;
      h.value = withTiming(fit, { duration: reduceMotion ? 0 : OPEN_MS, easing: PHASE_EASING }, (done) => {
        if (done) runOnJS(settledAs)('compressed', fit);
      });
    }
    wasFull.current = fullScreen;
  }, [fullScreen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    onFitChange?.(fit);
  }, [fit]); // eslint-disable-line react-hooks/exhaustive-deps
  // entering or leaving the full-screen (no body) state, or a new screen size: follow at once
  useEffect(() => {
    if (fullScreen) h.value = expanded; // eslint-disable-line react-hooks/immutability
  }, [fullScreen, expanded, h]);

  // the final report: glides to 92% (also follows a later change of the screen's height)
  useEffect(() => {
    if (!cover || report <= 0) return;
    // shared value: animated on the UI thread
    h.value = withTiming(report, { duration: reduceMotion ? 0 : COVER_MS, easing: PHASE_EASING }, (done) => {
      if (done) runOnJS(settledAs)('expanded', report);
    });
  }, [cover, report, reduceMotion, h, settledAs]);

  const goTo = useCallback(
    (snap: Exclude<SnapName, 'free'>, byUser: boolean, slow = false) => {
      const name = snap === 'peek' && !allowPeek ? 'compressed' : snap;
      const target = fullScreen ? expanded : heights[name];
      // eslint-disable-next-line react-hooks/immutability -- shared value: animated on the UI thread
      const opening = !reduceMotion && Date.now() < openingUntil.current;
      // the glide out of full screen already runs to this height: do not restart it
      if (opening && !byUser && target === openingTarget.current) return;
      const eased = slow && !reduceMotion ? COVER_MS : opening ? OPEN_MS : 0;
      const after = (done?: boolean) => {
        'worklet';
        if (done && onSettle) runOnJS(onSettle)(name, byUser, target);
      };
      // the phase glides (opening from full screen, the final report) are timed and ease out; every other snap rides the sheet spring
      h.value = eased
        ? withTiming(target, { duration: eased, easing: PHASE_EASING }, after)
        : duration === 0
          ? withTiming(target, { duration: 0 }, after)
          : withSpring(target, { ...SHEET_SPRING, overshootClamping: true }, after);
    },
    [allowPeek, duration, reduceMotion, expanded, fullScreen, h, heights, onSettle],
  );
  useImperativeHandle(ref, () => ({ snapTo: (snap, options) => goTo(snap, false, options?.slow) }), [goTo]);

  const toggle = useCallback(() => {
    onUserInteract?.();
    // a tap opens a collapsed sheet to the fit height, and collapses an open one to the handle
    goTo(h.value <= heights.min + 8 ? 'compressed' : 'min', true);
  }, [goTo, h, heights.min, onUserInteract]);

  /** Let go at any height. Close to the lowest or the highest, or after a hard flick, the sheet goes the rest of the way. */
  const release = useCallback(
    (value: number, velocity: number) => {
      if (velocity > 1400) return goTo(value < heights.compressed - 8 ? 'compressed' : 'expanded', true);
      if (velocity < -1400) return goTo(value > heights.compressed + 8 ? 'compressed' : 'min', true);
      if (value < heights.min + 56) return goTo('min', true);
      if (value > heights.expanded - 56) return goTo('expanded', true);
      if (onSettle) onSettle('free', true, value);
    },
    [goTo, heights, onSettle],
  );

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!fullScreen)
        .onBegin(() => {
          dragStart.value = h.value;
          if (onUserInteract) runOnJS(onUserInteract)();
        })
        .onUpdate((e) => {
          // only the height changes, and never beyond the lowest or the highest height (no overshoot)
          h.value = Math.min(heights.expanded, Math.max(heights.min, dragStart.value - e.translationY));
        })
        .onEnd((e) => {
          runOnJS(release)(h.value, -e.velocityY);
        }),
    [dragStart, fullScreen, h, heights.expanded, heights.min, onUserInteract, release],
  );
  const tap = useMemo(() => Gesture.Tap().enabled(!fullScreen).onEnd(() => runOnJS(toggle)()), [fullScreen, toggle]);
  const gesture = useMemo(() => Gesture.Exclusive(pan, tap), [pan, tap]);

  // the top corners ease from 28 to 12 over the last stretch before the expanded height (the full report)
  const style = useAnimatedStyle(() => {
    const k = expanded > 0 ? Math.min(1, Math.max(0, (h.value - (expanded - 120)) / 120)) : 0;
    const r = corner.sheet - (corner.sheet - EXPANDED_RADIUS) * k;
    return { height: h.value, borderTopStartRadius: r, borderTopEndRadius: r };
  });
  return (
    <Animated.View
      style={[
        styles.sheet,
        { backgroundColor: colors.sheetSurface, borderColor: alert ? colors.danger : caution ? colors.cautionBase : colors.sheetBorder, borderTopWidth: alert || caution ? 2 : 1, shadowColor: colors.shadow },
        style,
        shake,
      ]}
    >
      {fullScreen ? (
        <View style={styles.noHandle} />
      ) : (
        <GestureDetector gesture={gesture}>
          <View style={styles.handleZone} accessible accessibilityRole="adjustable" accessibilityLabel={t('ux.sheetHandle')}>
            <View style={[styles.handle, { backgroundColor: colors.lineStrong }]} />
          </View>
        </GestureDetector>
      )}
      {header ? (
        <View style={styles.header} onLayout={(e: LayoutChangeEvent) => setHeaderH(Math.round(e.nativeEvent.layout.height))}>
          {header}
        </View>
      ) : null}
      <View style={styles.body}>{children}</View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  // soft upward shadow; elevation draws it on Android (the fill is solid, so it never shows through)
  sheet: { position: 'absolute', start: 0, end: 0, bottom: 0, borderTopStartRadius: corner.sheet, borderTopEndRadius: corner.sheet, borderWidth: 0, borderTopWidth: 1, overflow: 'hidden',
    shadowOffset: { width: 0, height: -6 }, shadowOpacity: 0.08, shadowRadius: 16, elevation: 12 },
  handleZone: { height: HANDLE, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 36, height: 4, borderRadius: 2 },
  noHandle: { height: 12 },
  header: { paddingHorizontal: 16, paddingBottom: 8 },
  body: { flex: 1 },
});
