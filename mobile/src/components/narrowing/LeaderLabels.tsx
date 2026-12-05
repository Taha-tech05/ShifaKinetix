import { StyleSheet, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';

import { AppText } from '../AppText';
import { useCallback, useMemo, useState } from 'react';
import { useTheme } from '../../ui/ThemeProvider';
import type { Palette } from '../../ui/theme';

export interface LabelAnchor {
  id: string;
  name: string;
  /** Screen position (px, inside the viewer) of the muscle's centre. */
  x: number;
  y: number;
}

/** Space kept free around the labels: the top controls, the chat sheet at the bottom and the floating buttons at the end edge. */
export interface LabelInsets {
  top?: number;
  bottom?: number;
  /** Kept free at the left and the right edge of the viewer (the floating buttons: Re-focus, Reset view). */
  left?: number;
  right?: number;
}

/**
 * The full-screen scene (SceneHost): the region pill and the Muscle | Bone toggle overlap the top of the viewer, the chat sheet covers
 * `frameInset` px at the bottom, and the floating buttons (Re-focus, Reset view; in a dev build also Expo's tools button) sit at the right edge.
 */
export const SCENE_LABEL_INSETS = (frameInset = 0): LabelInsets => ({ top: 60, bottom: frameInset, right: 64 });

/** Smallest vertical gap between two labels on the same side. */
export const LABEL_GAP = 6;
/** Height used for a label before it has been measured (one line of text with its padding). */
const ESTIMATE_H = 28;
const EDGE = 8;
/** The widest a label may be, in px; on a narrow viewer at most this share of its width. */
const MAX_W = 200;
const MAX_SHARE = 0.42;

/** Move labels apart vertically so two never sit on top of each other (fixed row height). Kept for callers that do not measure. */
export function spreadLabels(ys: number[], min = ESTIMATE_H + LABEL_GAP): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  let last = -Infinity;
  const out = new Array<number>(ys.length);
  for (const o of order) {
    const y = Math.max(o.y, last + min);
    out[o.i] = y;
    last = y;
  }
  return out;
}

/**
 * Collision avoidance for the labels of one side. Each label wants its centre at its anchor's y; sorted by that y they are pushed
 * apart so that no two boxes (of their measured heights) come closer than `gap`, and kept inside [minY, maxY]: a forward pass pushes
 * down, a backward pass pulls back what spilled past the bottom. If they cannot all fit, the top ones win and the rest run on below.
 * Returns the centre y of each label, in the input order. Pure, so it can be tested.
 */
export function stackLabels(items: { y: number; h: number }[], minY: number, maxY: number, gap = LABEL_GAP): number[] {
  const order = items.map((it, i) => ({ ...it, i })).sort((a, b) => a.y - b.y);
  const placed = order.map((o) => o.y);
  const forward = () => {
    let bottom = minY - gap;
    order.forEach((o, k) => {
      placed[k] = Math.max(placed[k], bottom + gap + o.h / 2);
      bottom = placed[k] + o.h / 2;
    });
  };
  forward();
  let top = maxY + gap;
  for (let k = order.length - 1; k >= 0; k -= 1) {
    placed[k] = Math.min(placed[k], top - gap - order[k].h / 2);
    top = placed[k] - order[k].h / 2;
  }
  if (order.length > 0 && placed[0] - order[0].h / 2 < minY) {
    placed[0] = minY + order[0].h / 2;
    forward();
  }
  const out = new Array<number>(items.length);
  order.forEach((o, k) => {
    out[o.i] = placed[k];
  });
  return out;
}

/**
 * Leader-line labels on top of the model: the muscle name with its qualitative level only (no numbers). Each label sits at the
 * left or the right edge, on the side of its muscle, sizes to its text up to a sensible width (it wraps, it is never clipped),
 * keeps clear of the other labels, the top controls, the chat sheet and the floating buttons, and is joined to its muscle by a
 * thin line that always ends on the muscle's dot, however far the label had to move.
 */
export function LeaderLabels({ anchors, width, height = 0, insets }: { anchors: LabelAnchor[]; width: number; height?: number; insets?: LabelInsets }) {
  // the 3D stage follows the app mode (Taha, 2026-12-05): a solid pill on the mode's sheet surface, with the mode's text colour
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [sizes, setSizes] = useState<Record<string, { w: number; h: number }>>({});
  const measure = useCallback((id: string, e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    const h = Math.round(e.nativeEvent.layout.height);
    setSizes((s) => (s[id]?.w === w && s[id]?.h === h ? s : { ...s, [id]: { w, h } }));
  }, []);
  if (anchors.length === 0 || width <= 0) return null;

  const leftEdge = EDGE + (insets?.left ?? 0);
  const rightEdge = EDGE + (insets?.right ?? 0);
  const maxW = Math.max(80, Math.min(MAX_W, width * MAX_SHARE, (width - leftEdge - rightEdge) / 2));
  const minY = EDGE + (insets?.top ?? 0);
  const maxY = height > 0 ? Math.max(minY + ESTIMATE_H, height - EDGE - (insets?.bottom ?? 0)) : Number.POSITIVE_INFINITY;
  const sideOf = (a: LabelAnchor): 'left' | 'right' => (a.x < width / 2 ? 'left' : 'right');
  const centres: Record<string, number> = {};
  for (const side of ['left', 'right'] as const) {
    const group = anchors.filter((a) => sideOf(a) === side);
    const ys = stackLabels(group.map((a) => ({ y: a.y, h: sizes[a.id]?.h ?? ESTIMATE_H })), minY, maxY);
    group.forEach((a, i) => {
      centres[a.id] = ys[i];
    });
  }

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {anchors.map((a) => {
        const side = sideOf(a);
        const size = sizes[a.id] ?? { w: maxW, h: ESTIMATE_H };
        const cy = centres[a.id];
        // the line runs from the label's inner edge to the muscle's dot (angled when the label had to move)
        const x0 = side === 'left' ? leftEdge + size.w : width - rightEdge - size.w;
        const dx = a.x - x0;
        const dy = a.y - cy;
        const len = Math.sqrt(dx * dx + dy * dy);
        const angle = Math.atan2(dy, dx);
        const reaches = side === 'left' ? a.x > x0 : a.x < x0;
        return (
          <View key={a.id} style={StyleSheet.absoluteFill}>
            {reaches && len > 1 ? (
              <View style={[styles.line, { left: (x0 + a.x) / 2 - len / 2, top: (cy + a.y) / 2 - 0.75, width: len, transform: [{ rotate: `${angle}rad` }] }]} />
            ) : null}
            <View style={[styles.dot, { left: a.x - 4, top: a.y - 4 }]} />
            <View
              onLayout={(e: LayoutChangeEvent) => measure(a.id, e)}
              style={[styles.label, { maxWidth: maxW, top: cy - size.h / 2 }, side === 'left' ? { left: leftEdge } : { right: rightEdge }]}
            >
              <AppText variant="secondary" color={colors.text} style={styles.text} numberOfLines={3}>
                {a.name}
              </AppText>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  line: { position: 'absolute', height: 1.5, backgroundColor: colors.chrome },
  dot: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: colors.chrome, borderWidth: 1.5, borderColor: colors.sheetSurface },
  label: { position: 'absolute', minHeight: 26, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, backgroundColor: colors.sheetSurface, borderWidth: 1, borderColor: colors.sheetBorder },
  text: { fontWeight: '700', fontSize: 13, lineHeight: 16, flexShrink: 1 },
});
