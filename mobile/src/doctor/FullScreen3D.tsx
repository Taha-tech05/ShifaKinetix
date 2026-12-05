// The doctor's full-screen 3D body (Taha's decision, 2026-12-05): the same pack (usePack shares one loaded pack per body model, so
// opening this does not load the file again) and the same highlight plan as the assessment panel, with the Muscle | Bone switch,
// turn and zoom, and (when the screen can send) the annotate mode. The panel's own canvas is unmounted while this is open, so only
// one 3D canvas is drawn. Doctor-only.
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '../components/AppText';
import { Body3D } from '../components/body3d/Body3D';
import { StageFallback, StageLoading } from '../components/body3d/StageStatus';
import { usePack } from '../components/body3d/usePack';
import { CloseButton, useHoldFullScreen3D } from '../chat/Annotation3DModal';
import type { BodyLayer } from '../regions/types';
import { useT } from '../store/settings';
import { Chip } from '../ui/Chip';
import { useTheme } from '../ui/ThemeProvider';
import { AnnotateBar, annotateView, AnnotateToggle } from './AnnotateBar';
import type { AnnotateState } from './AnnotateBar';
import type { HighlightPlan } from './assessment';

interface Props {
  plan: HighlightPlan;
  focusPoint: { x: number; y: number; z: number } | null;
  layer: BodyLayer;
  onLayer: (layer: BodyLayer) => void;
  /** Present only when the screen can send an annotation. */
  annotate?: AnnotateState;
  onClose: () => void;
}

export function FullScreen3D({ plan, focusPoint, layer, onLayer, annotate, onClose }: Props) {
  const t = useT();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const state = usePack(true);
  const [first, setFirst] = useState(false);
  useHoldFullScreen3D(true);
  const annotating = !!annotate?.on;
  const view = annotateView(plan, annotate?.pins ?? [], layer, annotating);
  const focus = useMemo(() => (focusPoint ? { point: focusPoint, zoom: 1.6 } : null), [focusPoint]);
  return (
    <Modal visible animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={[styles.screen, { backgroundColor: colors.stageBg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        testID="fullscreen-3d">
        <View style={styles.stage}>
          {state.status === 'failed' ? (
            <View style={styles.center}><StageFallback onReload={state.reload} /></View>
          ) : (
            <>
              {state.pack ? (
                <Body3D pack={state.pack} layer={layer} highlightNames={view.strong} tintNames={view.light} tintColor={colors.involved}
                  markers={view.markers} markerColor={colors.pin} focus={focus} onFirstFrame={() => setFirst(true)}
                  onPick={annotating && annotate ? (r) => annotate.pick(r, layer) : undefined}
                  accessibilityLabel={t(annotating ? 'uxAnnotate.bodyLabelAnnotate' : 'doctorUi.bodyLabel')} />
              ) : null}
              {!state.pack || !first ? <StageLoading /> : null}
            </>
          )}
          <View style={[styles.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
            <View style={styles.tools} accessibilityRole="tablist">
              <Chip label={t('layers.muscle')} compact selected={layer === 'muscle'} onPress={() => onLayer('muscle')} />
              <Chip label={t('layers.bone')} compact selected={layer === 'bone'} onPress={() => onLayer('bone')} />
            </View>
            <CloseButton onPress={onClose} label={t('uxAnnotate.closeLabel')} testID="fullscreen-3d-close" />
          </View>
          {annotate ? (
            <View style={styles.annotateSwitch} pointerEvents="box-none"><AnnotateToggle state={annotate} /></View>
          ) : null}
        </View>
        {annotating && annotate ? (
          <ScrollView style={[styles.sheet, { backgroundColor: colors.sheetSurface, borderColor: colors.sheetBorder }]}
            contentContainerStyle={[styles.sheetBody, { paddingBottom: insets.bottom + 16 }]} keyboardShouldPersistTaps="handled">
            <AnnotateBar state={annotate} layer={layer} />
          </ScrollView>
        ) : (
          <View style={[styles.hint, { paddingBottom: insets.bottom + 12 }]} pointerEvents="none">
            <AppText variant="secondary" color={colors.muted}>{t('uxAnnotate.gestureHint')}</AppText>
          </View>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  stage: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', padding: 20 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 16 },
  tools: { flexDirection: 'row', gap: 6 },
  annotateSwitch: { position: 'absolute', bottom: 12, left: 16, right: 16, alignItems: 'center' },
  sheet: { maxHeight: '48%', borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1 },
  sheetBody: { padding: 16 },
  hint: { alignItems: 'center', paddingTop: 8 },
});
