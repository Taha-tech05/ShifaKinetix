import { Component, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { BodyLayer, BodySelection } from '../regions/types';
import { outOfScopeMessage } from '../regions/messages';
import { useSession } from '../store/session';
import { useT } from '../store/settings';
import { gradients, MIN_TAP, shadows, spacing } from '../theme';
import { AppText } from './AppText';
import { Body3D } from './body3d/Body3D';
import type { Body3DProps, BodyFocus, PickResult, ProjectedPoint } from './body3d/Body3D';
import { usePack } from './body3d/usePack';
import { useScreenFocused } from './body3d/useScreenFocused';
import { BodyPicker } from './BodyPicker';
import { Button } from './Button';
import { Card } from './Card';
import { useMemo } from 'react';
import { useTheme } from '../ui/ThemeProvider';
import { darkPalette, lightPalette } from '../ui/theme';
import type { Palette } from '../ui/theme';

export type { BodyLayer, BodySelection } from '../regions/types';

export interface BodyViewerProps {
  /** Ids of the current choice (side and sub-region, e.g. "shoulder_right_top"), used by the figure and list. */
  highlightedIds?: string[];
  /** Mesh names to highlight in the 3D body: one structure (exact mode) or a whole area (region mode). */
  highlightNames?: string[];
  /** The pointed zone's meshes, shaded with one uniform tint (see Body3D). */
  tintNames?: string[];
  /** Qualitative narrowing strength per tinted muscle mesh. */
  tintLevels?: Record<string, 'low' | 'moderate' | 'higher'>;
  /** Frame the camera on the tinted meshes (see Body3D). */
  focusTint?: boolean;
  /** Layer to start with. Default "muscle". The user can switch between "muscle" and "bone" in the viewer. */
  layer?: BodyLayer;
  onLayerChange?: (layer: BodyLayer) => void;
  /** Always returns a layer. hitStructure is a hint only, see regions/types.ts. */
  onSelect: (selection: BodySelection) => void;
  /** Scene mode: no studio card, no own layer menu, hint or list link. The layer comes from the `layer` prop and the host draws the chrome. */
  bare?: boolean;
  /** Taps do nothing (the body stays visible and turnable). */
  readOnly?: boolean;
  /** A model-space point to follow on screen, and the callback that receives its screen position (see Body3D). */
  anchor?: BodySelection['point'] | null;
  onProject?: (p: ProjectedPoint | null) => void;
  /** Receives every tap as the picker resolved it (a shoulder selection, another body area, or nothing), instead of onSelect and the hint. */
  onRawPick?: (r: PickResult) => void;
  /** Drawing on the body, and turning it from buttons (see Body3D). */
  draw?: Body3DProps['draw'];
  turn?: Body3DProps['turn'];
  /** Camera focus and marker points (see Body3D). */
  focus?: BodyFocus | null;
  markers?: BodySelection['point'][];
  /** Possible muscles to label and where their centres are on screen (see Body3D). */
  labels?: { id: string; meshNames: string[] }[];
  onLabels?: (points: { id: string; x: number; y: number }[]) => void;
  /** Reports what the last tap did, so the host can show a hint. */
  onMessage?: (m: 'none' | 'miss' | 'outOfScope') => void;
  /** Reports that the 3D body is drawing, or that it is unavailable and the plain picker is shown. */
  onStatus?: (s: 'loading' | 'ready' | 'plain') => void;
  /** Pixels at the bottom covered by the chat sheet: the whole body is framed in the rest. */
  frameInset?: number;
}

const LOAD_TIMEOUT_MS = 25000;
// Set EXPO_PUBLIC_DISABLE_3D=1 to force the plain picker (also how to test the fallback).
const FORCE_PLAIN = process.env.EXPO_PUBLIC_DISABLE_3D === '1';

/** Any render error inside the 3D view falls back to the plain picker instead of crashing the screen. */
class Boundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Two-option layer menu: Muscle (default) and Bone. No skin layer. */
function LayerMenu({ layer, onChange }: { layer: BodyLayer; onChange: (l: BodyLayer) => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const options: { value: BodyLayer; label: string }[] = [
    { value: 'muscle', label: t('layers.muscle') },
    { value: 'bone', label: t('layers.bone') },
  ];
  return (
    <View style={styles.menu} accessibilityLabel={t('layers.title')}>
      {options.map((o) => {
        const on = layer === o.value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.menuBtn, on && styles.menuOn]}
          >
            <AppText variant="secondary" color={on ? colors.onAccent : colors.text} style={styles.bold}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Body selection. Shows the 3D body when the lite model loads in time; otherwise the plain picker
 * (figure with tappable shoulders, and a list), which returns the same selection shape.
 * A tap on another body area (neck, chest, upper arm, ...) shows a "Full project" message and selects nothing.
 * Nothing else in the app depends on this component working.
 */
export function BodyViewer({ highlightedIds = [], highlightNames = [], tintNames, tintLevels, focusTint, layer: initialLayer = 'muscle', onLayerChange, onSelect, bare = false, readOnly = false, anchor, onProject, onMessage, onStatus, frameInset, onRawPick, focus, markers, draw, turn, labels, onLabels }: BodyViewerProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const [ownLayer, setLayer] = useState<BodyLayer>(initialLayer);
  const layer = bare ? initialLayer : ownLayer;
  const focused = useScreenFocused();
  const sex = useSession((s) => s.sex) ?? 'male';
  const packState = usePack(!FORCE_PLAIN && focused);
  const [timedOut, setTimedOut] = useState(false);
  const [boundaryFailed, setBoundaryFailed] = useState(false);
  const [usePlain, setUsePlain] = useState(false);
  const [message, setMessage] = useState<'none' | 'miss' | 'outOfScope'>('none');
  const [firstFrame, setFirstFrame] = useState(false);

  useEffect(() => {
    if (packState.status !== 'loading') return;
    const timer = setTimeout(() => setTimedOut(true), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [packState.status]);

  const failed = FORCE_PLAIN || packState.status === 'failed' || boundaryFailed || (timedOut && packState.status === 'loading');
  const ready = !failed && packState.status === 'ready' && packState.pack !== null && focused;
  useEffect(() => {
    onStatus?.(failed || usePlain ? 'plain' : ready && firstFrame ? 'ready' : 'loading');
  }, [failed, usePlain, ready, firstFrame]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeLayer = (l: BodyLayer) => {
    setLayer(l);
    setMessage('none');
    onLayerChange?.(l);
  };

  const report = (m: 'none' | 'miss' | 'outOfScope') => {
    setMessage(m);
    onMessage?.(m);
  };
  const plain = <BodyPicker highlightedIds={highlightedIds} layer={layer} onSelect={onSelect} />;

  if (failed) {
    return (
      <View style={styles.fill}>
        <Card tone="gray">
          <AppText variant="body" color={colors.text}>
            {t('body.unavailable')}
          </AppText>
        </Card>
        {plain}
      </View>
    );
  }

  if (usePlain) {
    return (
      <View style={styles.fill}>
        {plain}
        {ready ? <Button variant="text" label={t('body.show3d')} onPress={() => setUsePlain(false)} /> : null}
      </View>
    );
  }

  const canvas = (
    <>
      {ready ? (
        <Boundary onError={() => setBoundaryFailed(true)}>
          <Body3D
            pack={packState.pack!}
            layer={layer}
            sex={sex}
            highlightNames={highlightNames}
            tintNames={tintNames}
            tintLevels={tintLevels}
            focusTint={focusTint}
            labels={labels}
            onLabels={onLabels}
            tintColor={darkPalette.accent}
            anchor={anchor}
            onProject={onProject}
            frameInset={frameInset}
            focus={focus}
            draw={draw}
            turn={turn}
            markers={markers}
            markerColor={colors.accent}
            accessibilityLabel={t('body.tapHint')}
            onFirstFrame={() => setFirstFrame(true)}
            onPick={
              onRawPick
                ? onRawPick
                : readOnly
                ? undefined
                : (r) => {
                    if (r.type === 'selection') {
                      report('none');
                      onSelect(r.selection);
                    } else report(r.type === 'outOfScope' ? 'outOfScope' : 'miss');
                  }
            }
          />
        </Boundary>
      ) : null}
      {!ready || !firstFrame ? (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator size="large" color={colors.accent} />
          <AppText variant="body" color={lightPalette.muted}>
            {t('body.loading3d')}
          </AppText>
        </View>
      ) : null}
      {ready && !bare ? <LayerMenu layer={layer} onChange={changeLayer} /> : null}
    </>
  );

  // In scene mode the page gradient behind is the studio, so the canvas is transparent and has no card.
  if (bare) return <View style={styles.fill}>{canvas}</View>;
  return (
    <View style={styles.fill}>
      <LinearGradient colors={[...gradients.studio]} start={{ x: 0.5, y: 0.1 }} end={{ x: 0.5, y: 1 }} style={styles.canvas}>
        {canvas}
      </LinearGradient>
      <AppText variant="secondary" color={message === 'none' ? colors.muted : colors.text} style={styles.hint}>
        {message === 'outOfScope' ? outOfScopeMessage() : message === 'miss' ? t('body.tapArea') : t('body.tapHint')}
      </AppText>
      <Button variant="text" label={t('body.useList')} onPress={() => setUsePlain(true)} />
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  fill: { flex: 1, gap: spacing.xs },
  canvas: { flex: 1, borderRadius: 24, overflow: 'hidden' },
  loading: { ...(StyleSheet.absoluteFill as object), alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  hint: { textAlign: 'center' },
  menu: {
    position: 'absolute',
    top: 12,
    start: 12,
    flexDirection: 'row',
    padding: 4,
    gap: 4,
    borderRadius: 24,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  menuBtn: { minHeight: MIN_TAP, minWidth: MIN_TAP + 16, paddingHorizontal: 12, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  menuOn: { backgroundColor: colors.chrome },
  bold: { fontWeight: '700' },
});
