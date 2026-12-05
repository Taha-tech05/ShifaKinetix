// The doctor's "Annotate & Send to Patient" mode (Taha's decision, 2026-12-05): taps on the 3D body pin structures (at most
// ANNOTATION_MAX_PINS), a short note is written, a preview of the patient's card is shown, and Send hands both to the screen's
// `onSend`. Doctor-only. The note is the reply text, so the server's reply filter still decides what the patient sees.
// Pins are kept per layer; an annotation carries one layer, so only the pins of the layer on screen are sent.
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import type { PickResult } from '../components/body3d/Body3D';
import { AnnotationCard, annotationName } from '../chat/AnnotationCard';
import { ANNOTATION_MAX_PINS, ANNOTATION_NOTE_MAX, isValidAnnotation } from '../chat/annotation';
import type { Annotation } from '../chat/annotation';
import type { BodyLayer, Point3D } from '../regions/types';
import { useT } from '../store/settings';
import { HelperCallout, RetryBanner } from '../ui/feedback';
import { MIN_TOUCH } from '../ui/theme';
import type { HighlightPlan } from './assessment';
import { useTheme } from '../ui/ThemeProvider';

export interface Pin { meshName: string; point: Point3D; layer: BodyLayer }
export type AnnotateOnSend = (annotation: Annotation, note: string) => Promise<void>;

/** The pins of one layer, in the order they were pinned. */
export const pinsOn = (pins: Pin[], layer: BodyLayer) => pins.filter((p) => p.layer === layer);

/** Tapping a pinned structure removes it; a new one is added unless the layer already has the maximum (then `full` is true). */
export function togglePin(pins: Pin[], pin: Pin): { pins: Pin[]; full: boolean } {
  const same = (p: Pin) => p.meshName === pin.meshName && p.layer === pin.layer;
  if (pins.some(same)) return { pins: pins.filter((p) => !same(p)), full: false };
  if (pinsOn(pins, pin.layer).length >= ANNOTATION_MAX_PINS) return { pins, full: true };
  return { pins: [...pins, pin], full: false };
}

/** What is still missing before Send is allowed; null when the annotation can be sent. */
export type AnnotateMissing = 'needBoth' | 'needPin' | 'needNote' | null;
export function annotateMissing(pinCount: number, note: string): AnnotateMissing {
  const noPin = pinCount < 1;
  const noNote = note.trim().length === 0;
  if (noPin && noNote) return 'needBoth';
  if (noPin) return 'needPin';
  if (noNote) return 'needNote';
  return null;
}

/** The annotation of the pins on `layer`, or null when it would not pass the server's checks. */
export function buildAnnotation(pins: Pin[], layer: BodyLayer): Annotation | null {
  const a: Annotation = { structureIds: pinsOn(pins, layer).map((p) => p.meshName), layer };
  return isValidAnnotation(a) ? a : null;
}

/**
 * What the body draws while annotating: the pins of this layer highlighted and marked, the report's own plan kept as a light tint
 * behind them (context only). Without annotating, the report's plan as before.
 */
export function annotateView(plan: HighlightPlan, pins: Pin[], layer: BodyLayer, annotating: boolean): HighlightPlan {
  if (!annotating) return plan;
  const own = pinsOn(pins, layer);
  const pinned = own.map((p) => p.meshName);
  return {
    strong: pinned,
    light: [...new Set([...plan.strong, ...plan.light])].filter((n) => !pinned.includes(n)),
    markers: [...plan.markers, ...own.map((p) => p.point)],
  };
}

export interface AnnotateState {
  on: boolean;
  setOn: (on: boolean) => void;
  pins: Pin[];
  full: boolean;
  note: string;
  setNote: (v: string) => void;
  busy: boolean;
  failed: boolean;
  sent: boolean;
  /** Body3D's onPick while annotating. */
  pick: (r: PickResult, layer: BodyLayer) => void;
  remove: (pin: Pin) => void;
  send: (layer: BodyLayer) => Promise<void>;
}

/** Annotate state, held by the assessment panel so the inline and the full-screen body share the same pins and note. */
export function useAnnotateState(onSend: AnnotateOnSend | undefined): AnnotateState {
  const [on, setOn] = useState(false);
  const [pins, setPins] = useState<Pin[]>([]);
  const [full, setFull] = useState(false);
  const [note, setNoteRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sent, setSent] = useState(false);
  const pick = useCallback((r: PickResult, layer: BodyLayer) => {
    if (r.type !== 'selection' || !r.selection.hitStructure) return;
    const pin: Pin = { meshName: r.selection.hitStructure.meshName, point: r.selection.point, layer };
    const next = togglePin(pins, pin);
    setPins(next.pins); setFull(next.full); setSent(false);
  }, [pins]);
  const remove = useCallback((pin: Pin) => {
    setPins((cur) => cur.filter((p) => !(p.meshName === pin.meshName && p.layer === pin.layer)));
    setFull(false);
  }, []);
  const setNote = useCallback((v: string) => { setNoteRaw(v.slice(0, ANNOTATION_NOTE_MAX)); setSent(false); }, []);
  const send = useCallback(async (layer: BodyLayer) => {
    const annotation = buildAnnotation(pins, layer);
    const text = note.trim();
    if (!onSend || !annotation || !text || busy) return;
    setBusy(true); setFailed(false); setSent(false);
    try {
      await onSend(annotation, text);
      setPins((cur) => cur.filter((p) => p.layer !== layer));
      setNoteRaw(''); setFull(false); setSent(true);
    } catch {
      setFailed(true); // pins and note stay, so Retry sends the same annotation
    } finally { setBusy(false); }
  }, [pins, note, onSend, busy]);
  return { on, setOn, pins, full, note, setNote, busy, failed, sent, pick, remove, send };
}

/** The on/off switch shown in the body's toolbar. */
export function AnnotateToggle({ state }: { state: AnnotateState }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <Pressable onPress={() => state.setOn(!state.on)} accessibilityRole="switch" accessibilityState={{ checked: state.on }}
      accessibilityLabel={t('uxAnnotate.toggle')} testID="annotate-toggle" hitSlop={4}
      style={[styles.toggle, { borderColor: state.on ? colors.accentFill : colors.lineStrong, backgroundColor: state.on ? colors.accentFill : colors.sheetSurface }]}>
      <Ionicons name={state.on ? 'create' : 'create-outline'} size={18} color={state.on ? colors.onAccent : colors.text} />
      <AppText variant="secondary" color={state.on ? colors.onAccent : colors.text} style={styles.bold}>{t('uxAnnotate.toggle')}</AppText>
    </Pressable>
  );
}

/** Pins, note, preview and Send, under the body while annotating. */
export function AnnotateBar({ state, layer }: { state: AnnotateState; layer: BodyLayer }) {
  const t = useT();
  const { colors } = useTheme();
  const shown = pinsOn(state.pins, layer);
  const missing = annotateMissing(shown.length, state.note);
  const annotation = buildAnnotation(state.pins, layer);
  const disabled = missing !== null || !annotation || state.busy;
  return (
    <View style={styles.stack} testID="annotate-bar">
      <AppText variant="secondary" color={colors.muted}>{t('uxAnnotate.hint')}</AppText>
      <AppText variant="bodyStrong">{t('uxAnnotate.pinsTitle', { n: shown.length, max: ANNOTATION_MAX_PINS })}</AppText>
      {shown.length > 0 ? (
        <View style={styles.chips}>
          {shown.map((p) => {
            const name = annotationName(p.meshName);
            return (
              <View key={p.meshName} style={[styles.chip, { backgroundColor: colors.accentTint, borderColor: colors.accentFill }]}>
                <AppText variant="secondary" color={colors.accentText} style={styles.bold}>{name}</AppText>
                <Pressable onPress={() => state.remove(p)} accessibilityRole="button" accessibilityLabel={t('uxAnnotate.removePin', { name })}
                  hitSlop={8} testID={`annotate-remove-${p.meshName}`} style={styles.remove}>
                  <Ionicons name="close-circle" size={20} color={colors.accentText} />
                </Pressable>
              </View>
            );
          })}
        </View>
      ) : null}
      {state.pins.length > shown.length ? <AppText variant="secondary" color={colors.muted}>{t('uxAnnotate.oneLayer')}</AppText> : null}
      {state.full ? <HelperCallout testID="annotate-full" text={t('uxAnnotate.maxPins', { max: ANNOTATION_MAX_PINS })} /> : null}
      <TextInput value={state.note} onChangeText={state.setNote} multiline maxLength={ANNOTATION_NOTE_MAX} editable={!state.busy}
        accessibilityLabel={t('uxAnnotate.noteLabel')} placeholder={t('uxAnnotate.notePlaceholder')} placeholderTextColor={colors.muted}
        testID="annotate-note"
        style={[styles.input, { color: colors.text, borderColor: colors.lineStrong, backgroundColor: colors.surface }]} />
      <AppText variant="secondary" color={colors.muted} style={styles.count}>{`${state.note.length} / ${ANNOTATION_NOTE_MAX}`}</AppText>
      {annotation && state.note.trim() ? (
        <View style={styles.stack}>
          <AppText variant="secondary" color={colors.muted}>{t('uxAnnotate.preview')}</AppText>
          <AnnotationCard annotation={annotation} note={state.note.trim()} noViewer testID="annotate-preview" />
        </View>
      ) : null}
      {missing ? <HelperCallout testID="annotate-missing" text={t(`uxAnnotate.${missing}` as const)} /> : null}
      <View testID="annotate-send" accessibilityState={{ disabled }}>
        <Button label={state.busy ? t('uxAnnotate.sending') : t('uxAnnotate.send')} icon="send" disabled={disabled}
          onPress={() => { void state.send(layer); }} />
      </View>
      {state.failed ? <RetryBanner testID="annotate-failed" message={t('uxAnnotate.sendFailed')} busy={state.busy}
        onRetry={() => { void state.send(layer); }} /> : null}
      {state.sent ? <AppText variant="secondary" color={colors.safe} accessibilityRole="alert">{t('uxAnnotate.sent')}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: MIN_TOUCH, paddingStart: 12, paddingEnd: 4, borderRadius: 999, borderWidth: 1 },
  remove: { minWidth: MIN_TOUCH - 8, minHeight: MIN_TOUCH - 8, alignItems: 'center', justifyContent: 'center' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: MIN_TOUCH, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  input: { minHeight: 88, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 16, textAlignVertical: 'top' },
  count: { alignSelf: 'flex-end' },
  bold: { fontWeight: '700' },
});
