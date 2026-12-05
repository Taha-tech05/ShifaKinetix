// The doctor's assessment panel: a compact, read-only 3D body (turn it, no tap selection) showing where the patient pointed and, when
// the gate is SAFE, the muscles the server's narrowing ranked; a legend under it. Used in the report and in the chat's Assessment view.
// Doctor-only: it is drawn from the doctor report, which only a doctor can fetch. A doctor-only exception to the full-screen body of the
// patient app (docs/pending.md). "Full Screen 3D" opens the same body full screen (FullScreen3D.tsx); with `annotate` the doctor can pin
// structures and send them with a note to the patient (AnnotateBar.tsx, Taha's decision 2026-12-05). Taps select nothing otherwise.
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { AppText } from '../components/AppText';
import { BodyFigure } from '../components/BodyFigure';
import { Body3D } from '../components/body3d/Body3D';
import type { PickResult } from '../components/body3d/Body3D';
import { usePack } from '../components/body3d/usePack';
import { useScreenFocused } from '../components/body3d/useScreenFocused';
import { movementsFor } from '../movement/regionMovements';
import type { DoctorReport } from '../reports/doctorReport';
import { useT } from '../store/settings';
import { GlassCard } from '../ui/GlassCard';
import { useTheme } from '../ui/ThemeProvider';
import { Chip } from '../ui/Chip';
import { AnimatedBar, CARD_STAGGER_MS, SHEET_SPRING } from '../ui/motion';
import type { BodyLayer } from '../regions/types';
import { useFullScreen3D } from '../chat/Annotation3DModal';
import { AnnotateBar, annotateView, AnnotateToggle, useAnnotateState } from './AnnotateBar';
import type { AnnotateOnSend, AnnotateState } from './AnnotateBar';
import { FullScreen3D } from './FullScreen3D';
import { highlightPlan, muscleRows, panelNote, prettyId, regionKeyOf, selectionFacts } from './assessment';
import type { HighlightPlan } from './assessment';

/** The 3D body gets this long to draw its first frame; after that the plain figure is shown. */
export const BODY_TIMEOUT_MS = 25000;
const FORCE_PLAIN = process.env.EXPO_PUBLIC_DISABLE_3D === '1';
const HEIGHT = 260;
/** Card A in the doctor chat: compact, and the taller size after Expand / Rotate 3D. */
export const COMPACT_HEIGHT = 220;
export const EXPANDED_HEIGHT = 360;

function PanelBody({ plan, focusPoint, height = HEIGHT, layer = 'muscle', onPick }: { plan: HighlightPlan; focusPoint: { x: number; y: number; z: number } | null; height?: number; layer?: BodyLayer; onPick?: (r: PickResult) => void }) {
  const { colors } = useTheme();
  const t = useT();
  const focused = useScreenFocused();
  // a full-screen 3D view is open over this screen: this canvas is unmounted so only one is drawn (the pack stays loaded and shared)
  const covered = useFullScreen3D((s) => s.open > 0);
  const state = usePack(!FORCE_PLAIN && focused);
  const [first, setFirst] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  // the canvas is drawn again after the full-screen view closes: wait for its first frame again
  const [wasCovered, setWasCovered] = useState(covered);
  if (wasCovered !== covered) {
    setWasCovered(covered);
    if (covered) setFirst(false);
  }
  useEffect(() => {
    if (first || covered || FORCE_PLAIN) return undefined;
    const id = setTimeout(() => setTimedOut(true), BODY_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [first, covered]);
  const focus = useMemo(() => (focusPoint ? { point: focusPoint, zoom: 2.2 } : null), [focusPoint]);
  if (FORCE_PLAIN || state.status === 'failed' || (timedOut && !first)) {
    return <View testID="assessment-2d"><BodyFigure height={Math.min(height, HEIGHT)} /><AppText variant="secondary" color={colors.muted}>{t('doctorUi.body2d')}</AppText></View>;
  }
  return (
    <View style={[styles.box, { height: '100%', minHeight: Math.min(height, HEIGHT), backgroundColor: colors.stageBg, borderColor: colors.line }]}>
      {state.pack && focused && !covered ? (
        <Body3D pack={state.pack} layer={layer} highlightNames={plan.strong} tintNames={plan.light} tintColor={colors.involved}
          markers={plan.markers} markerColor={colors.pin} focus={focus} onFirstFrame={() => setFirst(true)} onPick={onPick}
          accessibilityLabel={t(onPick ? 'uxAnnotate.bodyLabelAnnotate' : 'doctorUi.bodyLabel')} />
      ) : null}
      {covered ? (
        <View style={styles.loading} pointerEvents="none" testID="assessment-covered">
          <AppText variant="secondary" color={colors.muted}>{t('uxAnnotate.shownFullScreen')}</AppText>
        </View>
      ) : !state.pack || !first ? (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator color={colors.accent} />
          <AppText variant="secondary" color={colors.muted}>{t('body.loading3d')}</AppText>
        </View>
      ) : null}
    </View>
  );
}

/** The 3D body in a box whose height springs between the compact and expanded sizes; the Muscle | Bone switch sits on top. */
function ExpandableBody({ plan, focusPoint, layer, setLayer, compact = COMPACT_HEIGHT, onPick, extraTools }: {
  plan: HighlightPlan; focusPoint: { x: number; y: number; z: number } | null; layer: BodyLayer; setLayer: (l: BodyLayer) => void;
  compact?: number; onPick?: (r: PickResult) => void; extraTools?: ReactNode;
}) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const tall = Math.max(compact, EXPANDED_HEIGHT);
  const h = useSharedValue(compact);
  useEffect(() => {
    const target = expanded ? tall : compact;
    h.value = reduceMotion ? target : withSpring(target, SHEET_SPRING);
  }, [expanded, reduceMotion, h, compact, tall]);
  const sized = useAnimatedStyle(() => ({ height: h.value }));
  return (
    <View style={styles.expandWrap}>
      <View style={styles.tools}>
        <View style={styles.toolsRow} accessibilityRole="tablist">
          <Chip label={t('layers.muscle')} compact selected={layer === 'muscle'} onPress={() => setLayer('muscle')} />
          <Chip label={t('layers.bone')} compact selected={layer === 'bone'} onPress={() => setLayer('bone')} />
        </View>
        <Chip label={t(expanded ? 'ux.collapse3d' : 'ux.expand3d')} icon={expanded ? 'contract-outline' : 'expand-outline'} compact
          selected={expanded} onPress={() => setExpanded((e) => !e)} />
        {extraTools}
      </View>
      <Animated.View testID="pinpoint-3d" style={[styles.sized, sized]}>
        <PanelBody plan={plan} focusPoint={focusPoint} height={expanded ? tall : compact} layer={layer} onPick={onPick} />
      </Animated.View>
    </View>
  );
}

/**
 * `expandable` (Card A of the doctor chat): the body starts compact and can be expanded and turned, and switched between muscle and
 * bone, without leaving the conversation. Without it the panel keeps its fixed height (the report screen).
 */
/** The "Full Screen 3D" button of the panel's toolbar. */
function FullScreenButton({ onPress }: { onPress: () => void }) {
  const t = useT();
  return <Chip label={t('uxAnnotate.fullScreen')} icon="expand-outline" compact onPress={onPress} />;
}

export interface AssessmentPanelProps {
  report: DoctorReport;
  expandable?: boolean;
  /** Height of the body box (the compact height when expandable). Default: the panel's own sizes. */
  height?: number;
  /** Present when the screen can send to the patient: adds "Annotate & Send to Patient" (inline and full screen). */
  annotate?: { onSend: AnnotateOnSend };
}

export function AssessmentPanel({ report, expandable = false, height, annotate }: AssessmentPanelProps) {
  const { colors } = useTheme();
  const t = useT();
  const [layer, setLayer] = useState<BodyLayer>('muscle');
  const [full, setFull] = useState(false);
  const annotateState = useAnnotateState(annotate?.onSend);
  const ann: AnnotateState | undefined = annotate ? annotateState : undefined;
  const annotating = !!ann?.on;
  const verdict = report.gate.verdict;
  const key = regionKeyOf(report.region);
  const facts = selectionFacts(report.selection);
  const rows = verdict === 'SAFE' ? muscleRows(report.narrowing) : [];
  const note = panelNote(verdict, report.narrowing);
  const plan = useMemo(() => highlightPlan(key, report.selection, report.narrowing, verdict), [key, report.selection, report.narrowing, verdict]);
  const cluster = verdict === 'SAFE' && report.narrowing?.cluster && rows.length > 0;
  // in most regions nobody moves: there the muscles come from the fixed muscle questions, and the wording must say so
  const fromQuestions = key !== null && movementsFor(key).length === 0;
  const focusPoint = report.selection?.point ?? null;
  const view = annotateView(plan, ann?.pins ?? [], layer, annotating);
  const onPick = annotating && ann ? (r: PickResult) => ann.pick(r, layer) : undefined;
  const extraTools = (
    <>
      <FullScreenButton onPress={() => setFull(true)} />
      {ann ? <AnnotateToggle state={ann} /> : null}
    </>
  );
  return (
    <GlassCard airy style={styles.card}>
      <AppText variant="h3" accessibilityRole="header">{t('doctorUi.panelTitle')}</AppText>
      {expandable
        ? <ExpandableBody plan={view} focusPoint={focusPoint} layer={layer} setLayer={setLayer} compact={height} onPick={onPick} extraTools={extraTools} />
        : (
          <>
            <View style={styles.tools}>{extraTools}</View>
            <View style={{ height: height ?? HEIGHT }}><PanelBody plan={view} focusPoint={focusPoint} height={height} layer={layer} onPick={onPick} /></View>
          </>
        )}
      {annotating && ann && !full ? <AnnotateBar state={ann} layer={layer} /> : null}
      {full ? (
        <FullScreen3D plan={plan} focusPoint={focusPoint} layer={layer} onLayer={setLayer} annotate={ann} onClose={() => setFull(false)} />
      ) : null}

      <View style={styles.where} accessible accessibilityLabel={t('doctorUi.whereTitle')}>
        <AppText variant="bodyStrong">{t('doctorUi.whereTitle')}</AppText>
        {facts ? (
          <>
            <AppText variant="secondary">{`${t('doctorUi.fact.side')}: ${facts.side ? t(facts.side === 'left' ? 'doctorUi.sideLeft' : 'doctorUi.sideRight') : t('doctorUi.notRecorded')}`}</AppText>
            <AppText variant="secondary">{`${t('doctorUi.subRegion')}: ${prettyId(facts.subRegion)}`}</AppText>
            <AppText variant="secondary">{`${t('doctorUi.pointPinned')}: ${facts.point ? t('doctorUi.yes') : t('doctorUi.notRecorded')}`}</AppText>
            <AppText variant="secondary">{`${t('doctorUi.structureHit')}: ${facts.hitStructure ?? t('doctorUi.notRecorded')}`}</AppText>
          </>
        ) : <AppText variant="secondary" color={colors.muted}>{t('doctorUi.selectionNotRecorded')}</AppText>}
      </View>

      {note === 'urgent' ? <AppText variant="bodyStrong" color={colors.caution}>{t('doctorUi.noNarrowingUrgent')}</AppText> : null}
      {note === 'still' ? (
        <>
          <AppText variant="secondary" color={colors.muted}>{t(fromQuestions ? 'doctorReport.narrowingNoneQuestions' : 'doctorReport.narrowingNone')}</AppText>
          <AppText variant="secondary" color={colors.caution}>{t('doctorUi.stillNarrowing')}</AppText>
        </>
      ) : null}

      {rows.length > 0 ? (
        <View style={styles.legend}>
          <AppText variant="bodyStrong">{t('doctorUi.legendTitle')}</AppText>
          <AppText variant="secondary" color={colors.muted}>{t(fromQuestions ? 'doctorReport.narrowingHintQuestions' : 'doctorReport.narrowingHint')}</AppText>
          <AppText variant="secondary" color={colors.muted}>{t('doctorUi.scoreNote')}</AppText>
          {cluster ? <AppText variant="secondary" color={colors.text} style={styles.bold}>{t('doctorUi.cluster', { names: rows.map((r) => r.name).join(', ') })}</AppText> : null}
          {cluster ? <AppText variant="secondary" color={colors.muted}>{t(fromQuestions ? 'doctorReport.clusterQuestions' : 'doctorReport.cluster')}</AppText> : null}
          {rows.map((r, i) => (
            <View key={r.muscleId} style={styles.row} accessible accessibilityLabel={`${t('doctorReport.rank', { n: r.rank })}. ${r.name}. ${Math.round(r.confidence * 100)}%. ${r.reason}`}>
              <View style={styles.line}>
                <View style={[styles.rank, { backgroundColor: r.group === 'top' ? colors.accentFill : colors.accentTint }]}>
                  <AppText variant="secondary" color={r.group === 'top' ? colors.onAccent : colors.accentText} style={styles.bold}>{String(r.rank)}</AppText>
                </View>
                <AppText variant="bodyStrong" style={styles.grow}>{r.name}</AppText>
                <AppText variant="secondary" color={colors.muted}>{`${Math.round(r.confidence * 100)}%`}</AppText>
              </View>
              <AnimatedBar value={r.confidence} height={8} delay={i * CARD_STAGGER_MS} color={r.group === 'top' ? colors.involved : colors.lineStrong} />
              <AppText variant="secondary" color={colors.muted}>{r.reason}</AppText>
            </View>
          ))}
        </View>
      ) : null}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  box: { borderRadius: 20, overflow: 'hidden', borderWidth: 1 },
  expandWrap: { gap: 8 },
  tools: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  toolsRow: { flexDirection: 'row', gap: 6 },
  sized: { overflow: 'hidden', borderRadius: 20 },
  loading: { ...(StyleSheet.absoluteFill as object), alignItems: 'center', justifyContent: 'center', gap: 8 },
  where: { gap: 2 },
  legend: { gap: 8 },
  row: { gap: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rank: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  bold: { fontWeight: '800' },
});
