// The doctor's "Annotate & Send to Patient" mode (Taha's decisions, 2026-12-05). Two ways to place a pin on the 3D body:
// - "Pin structure": tap a muscle or a bone (either layer) to pin that structure; tap it again to remove it.
// - "Mark spot": tap anywhere on the body to mark a spot, for a joint, bone or general zone that is not one structure; tap near a
//   marked spot (within SPOT_NEAR_M) to remove it.
// Every pin carries a type tag (Muscle, Bone, Joint, Tendon, Ligament, Nerve, Area) the doctor can change, so the doctor is never forced
// to say "muscle" when the impression is a joint or a nerve. At most ANNOTATION_MAX_PINS pins in all. A short note is written, a preview
// of the patient's card is shown, and Send hands both to the screen's `onSend`. Doctor-only. The note is the reply text, so the server's
// reply filter still decides what the patient sees.
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import type { PickResult } from '../components/body3d/Body3D';
import { AnnotationCard, pinKey, pinName, tagLabel } from '../chat/AnnotationCard';
import { ANNOTATION_MAX_PINS, ANNOTATION_NOTE_MAX, copyAnnotation, isValidAnnotation, PIN_TAGS } from '../chat/annotation';
import type { Annotation, AnnotationPin, PinTag } from '../chat/annotation';
import type { BodyLayer, Point3D } from '../regions/types';
import { useT } from '../store/settings';
import { HelperCallout, RetryBanner } from '../ui/feedback';
import { MIN_TOUCH } from '../ui/theme';
import type { HighlightPlan } from './assessment';
import { useTheme } from '../ui/ThemeProvider';

/** A pin as the annotate mode holds it: the pin that is sent, plus where to draw its marker and the layer it was placed on. */
export type Pin = AnnotationPin & { at: Point3D; placedOn: BodyLayer };
export type AnnotateOnSend = (annotation: Annotation, note: string) => Promise<void>;
export type AnnotateMode = 'structure' | 'spot';

/** A tap this close (metres) to a marked spot removes it instead of marking another. */
export const SPOT_NEAR_M = 0.02;
const dist = (a: Point3D, b: Point3D) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Pins in the order they were placed; `full` is true when a new one was refused because there are already ANNOTATION_MAX_PINS. */
export function togglePin(pins: Pin[], pin: Pin): { pins: Pin[]; full: boolean } {
  const same = (p: Pin) => (pin.kind === 'structure'
    ? p.kind === 'structure' && p.id === pin.id
    : p.kind === 'spot' && dist(p.at, pin.at) <= SPOT_NEAR_M);
  if (pins.some(same)) return { pins: pins.filter((p) => !same(p)), full: false };
  if (pins.length >= ANNOTATION_MAX_PINS) return { pins, full: true };
  return { pins: [...pins, pin], full: false };
}

/** The pin a tap makes in `mode`, or null when the tap cannot make one (off the body, or no structure under it). */
export function pinFromPick(r: PickResult, mode: AnnotateMode, layer: BodyLayer): Pin | null {
  if (r.type !== 'selection') return null;
  const { point, regionId, hitStructure } = r.selection;
  if (mode === 'spot') {
    return { kind: 'spot', point: [point.x, point.y, point.z], regionId, tag: 'area', at: point, placedOn: layer };
  }
  if (!hitStructure) return null;
  return { kind: 'structure', id: hitStructure.meshName, tag: hitStructure.kind === 'bone' ? 'bone' : 'muscle', at: point, placedOn: layer };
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

/** The annotation of all pins (`layer` is the one on screen), or null when it would not pass the server's checks. */
export function buildAnnotation(pins: Pin[], layer: BodyLayer): Annotation | null {
  const a = {
    pins: pins.map((p): AnnotationPin => (p.kind === 'structure'
      ? { kind: 'structure', id: p.id, tag: p.tag }
      : { kind: 'spot', point: p.point, regionId: p.regionId, tag: p.tag })),
    layer,
  };
  return isValidAnnotation(a) ? copyAnnotation(a) : null;
}

/**
 * What the body draws while annotating: the pinned structures highlighted, every pin marked, the report's own plan kept as a light
 * tint behind them (context only). Without annotating, the report's plan as before.
 */
export function annotateView(plan: HighlightPlan, pins: Pin[], _layer: BodyLayer, annotating: boolean): HighlightPlan {
  if (!annotating) return plan;
  const pinned = pins.flatMap((p) => (p.kind === 'structure' ? [p.id] : []));
  return {
    strong: pinned,
    light: [...new Set([...plan.strong, ...plan.light])].filter((n) => !pinned.includes(n)),
    markers: [...plan.markers, ...pins.map((p) => p.at)],
  };
}

export interface AnnotateState {
  on: boolean;
  setOn: (on: boolean) => void;
  mode: AnnotateMode;
  setMode: (m: AnnotateMode) => void;
  pins: Pin[];
  full: boolean;
  /** True after a "Pin structure" tap that had no structure under it. */
  missed: boolean;
  note: string;
  setNote: (v: string) => void;
  busy: boolean;
  failed: boolean;
  sent: boolean;
  /** Body3D's onPick while annotating. */
  pick: (r: PickResult, layer: BodyLayer) => void;
  remove: (pin: Pin) => void;
  retag: (pin: Pin, tag: PinTag) => void;
  send: (layer: BodyLayer) => Promise<void>;
}

/** Annotate state, held by the assessment panel so the inline and the full-screen body share the same pins and note. */
export function useAnnotateState(onSend: AnnotateOnSend | undefined): AnnotateState {
  const [on, setOn] = useState(false);
  const [mode, setMode] = useState<AnnotateMode>('structure');
  const [pins, setPins] = useState<Pin[]>([]);
  const [full, setFull] = useState(false);
  const [missed, setMissed] = useState(false);
  const [note, setNoteRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sent, setSent] = useState(false);
  const pick = useCallback((r: PickResult, layer: BodyLayer) => {
    const pin = pinFromPick(r, mode, layer);
    setMissed(pin === null && mode === 'structure' && r.type === 'selection');
    if (!pin) return;
    const next = togglePin(pins, pin);
    setPins(next.pins); setFull(next.full); setSent(false);
  }, [pins, mode]);
  const remove = useCallback((pin: Pin) => {
    setPins((cur) => cur.filter((p) => pinKey(p) !== pinKey(pin)));
    setFull(false);
  }, []);
  const retag = useCallback((pin: Pin, tag: PinTag) => {
    setPins((cur) => cur.map((p) => (pinKey(p) === pinKey(pin) ? { ...p, tag } : p)));
    setSent(false);
  }, []);
  const setNote = useCallback((v: string) => { setNoteRaw(v.slice(0, ANNOTATION_NOTE_MAX)); setSent(false); }, []);
  const send = useCallback(async (layer: BodyLayer) => {
    const annotation = buildAnnotation(pins, layer);
    const text = note.trim();
    if (!onSend || !annotation || !text || busy) return;
    setBusy(true); setFailed(false); setSent(false);
    try {
      await onSend(annotation, text);
      setPins([]); setNoteRaw(''); setFull(false); setSent(true);
    } catch {
      setFailed(true); // pins and note stay, so Retry sends the same annotation
    } finally { setBusy(false); }
  }, [pins, note, onSend, busy]);
  return { on, setOn, mode, setMode, pins, full, missed, note, setNote, busy, failed, sent, pick, remove, retag, send };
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

/** "Pin structure" | "Mark spot". */
function ModeSwitch({ state }: { state: AnnotateState }) {
  const t = useT();
  const { colors } = useTheme();
  const modes: { key: AnnotateMode; icon: 'pin-outline' | 'locate-outline'; label: string }[] = [
    { key: 'structure', icon: 'pin-outline', label: t('uxAnnotate2.modeStructure') },
    { key: 'spot', icon: 'locate-outline', label: t('uxAnnotate2.modeSpot') },
  ];
  return (
    <View accessibilityRole="tablist" style={[styles.segment, { borderColor: colors.line, backgroundColor: colors.surface }]}>
      {modes.map((m) => {
        const selected = state.mode === m.key;
        return (
          <Pressable key={m.key} onPress={() => state.setMode(m.key)} accessibilityRole="tab" accessibilityState={{ selected }}
            accessibilityLabel={m.label} testID={`annotate-mode-${m.key}`}
            style={[styles.segmentItem, selected ? { backgroundColor: colors.accentFill } : null]}>
            <Ionicons name={m.icon} size={16} color={selected ? colors.onAccent : colors.text} />
            <AppText variant="secondary" color={selected ? colors.onAccent : colors.text} style={[styles.bold, styles.shrink]}>{m.label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One pin: its type tag (tap to change it) and name, and a remove button. Wraps inside the bar, never past its edge. */
function PinChip({ pin, state, editing, onEdit }: { pin: Pin; state: AnnotateState; editing: boolean; onEdit: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const name = pinName(pin, t);
  const tag = tagLabel(pin.tag, t);
  const key = pinKey(pin);
  return (
    <View style={styles.pinBlock}>
      <View style={[styles.chip, { backgroundColor: colors.accentTint, borderColor: colors.accentFill }]}>
        <Pressable onPress={onEdit} accessibilityRole="button" accessibilityState={{ expanded: editing }}
          accessibilityLabel={t('uxAnnotate2.changeTag', { name, tag })} testID={`annotate-tag-${key}`} style={styles.chipMain}>
          <Ionicons name={pin.kind === 'spot' ? 'locate-outline' : 'pin-outline'} size={16} color={colors.accentText} />
          <AppText variant="secondary" color={colors.accentText} style={styles.shrink}>
            <AppText variant="secondary" color={colors.accentText} style={styles.bold}>{tag}</AppText>
            {` · ${name}`}
          </AppText>
          <Ionicons name={editing ? 'chevron-up' : 'chevron-down'} size={14} color={colors.accentText} />
        </Pressable>
        <Pressable onPress={() => state.remove(pin)} accessibilityRole="button" accessibilityLabel={t('uxAnnotate.removePin', { name })}
          hitSlop={8} testID={`annotate-remove-${key}`} style={styles.remove}>
          <Ionicons name="close-circle" size={20} color={colors.accentText} />
        </Pressable>
      </View>
      {editing ? (
        <View style={styles.tags} accessibilityRole="radiogroup" accessibilityLabel={t('uxAnnotate2.tagTitle')}>
          {PIN_TAGS.map((tg) => {
            const selected = tg === pin.tag;
            return (
              <Pressable key={tg} onPress={() => { state.retag(pin, tg); onEdit(); }} accessibilityRole="radio"
                accessibilityState={{ selected }} accessibilityLabel={tagLabel(tg, t)} testID={`annotate-tag-${key}-${tg}`}
                style={[styles.tagPill, {
                  borderColor: selected ? colors.accentFill : colors.sheetBorder,
                  backgroundColor: selected ? colors.accentFill : colors.sheetSurface,
                }]}>
                <AppText variant="secondary" color={selected ? colors.onAccent : colors.text} style={styles.bold}>{tagLabel(tg, t)}</AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** Mode switch, pins, note, preview and Send, under the body while annotating. */
export function AnnotateBar({ state, layer }: { state: AnnotateState; layer: BodyLayer }) {
  const t = useT();
  const { colors } = useTheme();
  const [editing, setEditing] = useState<string | null>(null);
  const missing = annotateMissing(state.pins.length, state.note);
  const annotation = buildAnnotation(state.pins, layer);
  const disabled = missing !== null || !annotation || state.busy;
  return (
    <View style={styles.stack} testID="annotate-bar">
      <ModeSwitch state={state} />
      <AppText variant="secondary" color={colors.muted}>
        {t(state.mode === 'spot' ? 'uxAnnotate2.hintSpot' : 'uxAnnotate2.hintStructure')}
      </AppText>
      {state.missed ? <HelperCallout testID="annotate-missed" text={t('uxAnnotate2.missed')} /> : null}
      <AppText variant="bodyStrong">{t('uxAnnotate.pinsTitle', { n: state.pins.length, max: ANNOTATION_MAX_PINS })}</AppText>
      {state.pins.length > 0 ? (
        <View style={styles.chips} testID="annotate-chips">
          {state.pins.map((p) => {
            const key = pinKey(p);
            return <PinChip key={key} pin={p} state={state} editing={editing === key} onEdit={() => setEditing(editing === key ? null : key)} />;
          })}
        </View>
      ) : null}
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
  stack: { gap: 8, alignSelf: 'stretch', minWidth: 0 },
  // pins wrap onto new lines inside the bar; a chip is never wider than the bar and its text wraps
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignSelf: 'stretch' },
  pinBlock: { maxWidth: '100%', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%', minHeight: MIN_TOUCH, paddingStart: 10, paddingEnd: 2, borderRadius: 22, borderWidth: 1 },
  chipMain: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minHeight: MIN_TOUCH, paddingVertical: 6 },
  shrink: { flexShrink: 1 },
  remove: { minWidth: MIN_TOUCH - 4, minHeight: MIN_TOUCH - 4, alignItems: 'center', justifyContent: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, maxWidth: '100%' },
  tagPill: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  segment: { flexDirection: 'row', alignSelf: 'stretch', borderWidth: 1, borderRadius: 999, padding: 3, gap: 3 },
  segmentItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: MIN_TOUCH - 4, paddingHorizontal: 8, borderRadius: 999 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: MIN_TOUCH, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  input: { minHeight: 88, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 16, textAlignVertical: 'top' },
  count: { alignSelf: 'flex-end' },
  bold: { fontWeight: '700' },
});
