// Full-screen 3D view of a doctor's annotation: the body on the annotation's layer with exactly the pinned structures highlighted.
// Turn and zoom with the usual gestures; taps do nothing (read-only). Loading skeleton, and "Reload 3D View" when the body failed.
// Only names are shown: no level, score or condition (CLAUDE.md section 3).
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { AppText } from '../components/AppText';
import { Body3D } from '../components/body3d/Body3D';
import { StageFallback, StageLoading } from '../components/body3d/StageStatus';
import { usePack } from '../components/body3d/usePack';
import { useT } from '../store/settings';
import { MIN_TOUCH } from '../ui/theme';
import { useTheme } from '../ui/ThemeProvider';
import { spotPointsOf, structureIdsOf } from './annotation';
import type { Annotation } from './annotation';

/** A stable whole-body focus; with focusTint the camera frames the pinned structures inside it. */
const FOCUS = { point: { x: 0, y: 0.9, z: 0 }, zoom: 1 };

/**
 * How many full-screen 3D views are open. A compact body on the screen behind (the doctor's assessment panel) unmounts its canvas
 * while this is above 0, so only one 3D canvas is drawn at a time.
 */
export const useFullScreen3D = create<{ open: number }>(() => ({ open: 0 }));
/** Counts this component as an open full-screen 3D view while `active`. */
export function useHoldFullScreen3D(active: boolean) {
  useEffect(() => {
    if (!active) return undefined;
    useFullScreen3D.setState((s) => ({ open: s.open + 1 }));
    return () => useFullScreen3D.setState((s) => ({ open: Math.max(0, s.open - 1) }));
  }, [active]);
}

/** A top-end round Close button (44pt+), shared by the full-screen 3D views. */
export function CloseButton({ onPress, label, testID }: { onPress: () => void; label: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} testID={testID}
      style={[styles.close, { backgroundColor: colors.sheetSurface, borderColor: colors.lineStrong }]}>
      <Ionicons name="close" size={22} color={colors.text} />
    </Pressable>
  );
}

export function Annotation3DModal({ annotation, names, onClose }: { annotation: Annotation; names: string[]; onClose: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const state = usePack(true);
  const [first, setFirst] = useState(false);
  useHoldFullScreen3D(true);
  return (
    <Modal visible animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={onClose} statusBarTranslucent>
      <View testID="annotation-3d-modal" style={[styles.screen, { backgroundColor: colors.stageBg }]}>
        {state.status === 'failed' ? (
          <View style={styles.center}><StageFallback onReload={state.reload} /></View>
        ) : (
          <>
            {state.pack ? (
              <Body3D pack={state.pack} layer={annotation.layer} highlightNames={structureIdsOf(annotation)}
                tintNames={structureIdsOf(annotation)} tintColor={colors.involved} focusTint
                markers={spotPointsOf(annotation)} markerColor={colors.pin}
                focus={FOCUS} onFirstFrame={() => setFirst(true)}
                accessibilityLabel={t('uxAnnotate.viewerLabel')} />
            ) : null}
            {!state.pack || !first ? <StageLoading /> : null}
          </>
        )}
        <View style={[styles.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
          <View style={[styles.title, { backgroundColor: colors.sheetSurface, borderColor: colors.line }]}>
            <AppText variant="bodyStrong" accessibilityRole="header">{t('uxAnnotate.viewerTitle')}</AppText>
            <AppText variant="secondary" color={colors.muted} numberOfLines={3}>{names.join(', ')}</AppText>
          </View>
          <CloseButton onPress={onClose} label={t('uxAnnotate.closeLabel')} testID="annotation-3d-close" />
        </View>
        <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]} pointerEvents="none">
          <AppText variant="secondary" color={colors.muted}>{t('uxAnnotate.gestureHint')}</AppText>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', padding: 20 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 16 },
  title: { flex: 1, gap: 2, padding: 12, borderRadius: 16, borderWidth: 1 },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center' },
  close: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
