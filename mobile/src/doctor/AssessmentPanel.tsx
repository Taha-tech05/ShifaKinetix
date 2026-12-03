// The doctor's assessment panel: a compact, read-only 3D body (turn it, no tap selection) showing where the patient pointed and, when
// the gate is SAFE, the muscles the server's narrowing ranked; a legend under it. Used in the report and in the chat's Assessment view.
// Doctor-only: it is drawn from the doctor report, which only a doctor can fetch. A doctor-only exception to the full-screen body of the
// patient app (docs/pending.md).
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { BodyFigure } from '../components/BodyFigure';
import { Body3D } from '../components/body3d/Body3D';
import { usePack } from '../components/body3d/usePack';
import { useScreenFocused } from '../components/body3d/useScreenFocused';
import { movementsFor } from '../movement/regionMovements';
import type { DoctorReport } from '../reports/doctorReport';
import { useT } from '../store/settings';
import { GlassCard } from '../ui/GlassCard';
import { useTheme } from '../ui/ThemeProvider';
import { scenePalette } from '../ui/theme';
import { highlightPlan, muscleRows, panelNote, prettyId, regionKeyOf, selectionFacts } from './assessment';
import type { HighlightPlan } from './assessment';

/** The 3D body gets this long to draw its first frame; after that the plain figure is shown. */
export const BODY_TIMEOUT_MS = 25000;
const FORCE_PLAIN = process.env.EXPO_PUBLIC_DISABLE_3D === '1';
const HEIGHT = 260;

function PanelBody({ plan, focusPoint }: { plan: HighlightPlan; focusPoint: { x: number; y: number; z: number } | null }) {
  const { colors } = useTheme();
  const t = useT();
  const focused = useScreenFocused();
  const state = usePack(!FORCE_PLAIN && focused);
  const [first, setFirst] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    if (first || FORCE_PLAIN) return undefined;
    const id = setTimeout(() => setTimedOut(true), BODY_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [first]);
  const focus = useMemo(() => (focusPoint ? { point: focusPoint, zoom: 2.2 } : null), [focusPoint]);
  if (FORCE_PLAIN || state.status === 'failed' || (timedOut && !first)) {
    return <View testID="assessment-2d"><BodyFigure height={HEIGHT} /><AppText variant="secondary" color={colors.muted}>{t('doctorUi.body2d')}</AppText></View>;
  }
  return (
    <LinearGradient colors={[scenePalette.gradient[1], scenePalette.gradient[0]]} start={{ x: 0.5, y: 0.2 }} end={{ x: 0.5, y: 1 }} style={[styles.box, { height: HEIGHT }]}>
      {state.pack && focused ? (
        <Body3D pack={state.pack} layer="muscle" highlightNames={plan.strong} tintNames={plan.light} tintColor={colors.involved}
          markers={plan.markers} markerColor={colors.pin} focus={focus} onFirstFrame={() => setFirst(true)}
          accessibilityLabel={t('doctorUi.bodyLabel')} />
      ) : null}
      {!state.pack || !first ? (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator color={scenePalette.accent} />
          <AppText variant="secondary" color={scenePalette.muted}>{t('body.loading3d')}</AppText>
        </View>
      ) : null}
    </LinearGradient>
  );
}

export function AssessmentPanel({ report }: { report: DoctorReport }) {
  const { colors } = useTheme();
  const t = useT();
  const verdict = report.gate.verdict;
  const key = regionKeyOf(report.region);
  const facts = selectionFacts(report.selection);
  const rows = verdict === 'SAFE' ? muscleRows(report.narrowing) : [];
  const note = panelNote(verdict, report.narrowing);
  const plan = useMemo(() => highlightPlan(key, report.selection, report.narrowing, verdict), [key, report.selection, report.narrowing, verdict]);
  const cluster = verdict === 'SAFE' && report.narrowing?.cluster && rows.length > 0;
  // in most regions nobody moves: there the muscles come from the fixed muscle questions, and the wording must say so
  const fromQuestions = key !== null && movementsFor(key).length === 0;
  return (
    <GlassCard airy style={styles.card}>
      <AppText variant="h3" accessibilityRole="header">{t('doctorUi.panelTitle')}</AppText>
      <PanelBody plan={plan} focusPoint={report.selection?.point ?? null} />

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
          {rows.map((r) => (
            <View key={r.muscleId} style={styles.row} accessible accessibilityLabel={`${t('doctorReport.rank', { n: r.rank })}. ${r.name}. ${Math.round(r.confidence * 100)}%. ${r.reason}`}>
              <View style={styles.line}>
                <View style={[styles.rank, { backgroundColor: r.group === 'top' ? colors.accentFill : colors.accentTint }]}>
                  <AppText variant="secondary" color={r.group === 'top' ? colors.onAccent : colors.accentText} style={styles.bold}>{String(r.rank)}</AppText>
                </View>
                <AppText variant="bodyStrong" style={styles.grow}>{r.name}</AppText>
                <AppText variant="secondary" color={colors.muted}>{`${Math.round(r.confidence * 100)}%`}</AppText>
              </View>
              <View style={[styles.track, { backgroundColor: colors.track }]}>
                <View style={[styles.fill, { width: `${Math.round(r.confidence * 100)}%`, backgroundColor: r.group === 'top' ? colors.involved : colors.accentTint }]} />
              </View>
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
  box: { borderRadius: 24, overflow: 'hidden' },
  loading: { ...(StyleSheet.absoluteFill as object), alignItems: 'center', justifyContent: 'center', gap: 8 },
  where: { gap: 2 },
  legend: { gap: 8 },
  row: { gap: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rank: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  bold: { fontWeight: '800' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
});
