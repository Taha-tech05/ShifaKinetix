import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { successHaptic } from '../../ui/motion';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { CautionStrip } from '../../components/CautionStrip';
import { muscleName, NarrowingChips, useCategoryName } from '../../components/narrowing/CandidateStrip';
import { SafeGuard } from '../../flow/SafeGuard';
import { Handoff } from '../../handoff/Handoff';
import type { HandoffChoice } from '../../handoff/Handoff';
import { AutoUploadNotice } from '../../server/autoUpload';
import { DescriptionUpload } from '../../description/DescriptionStep';
import { MOVEMENTS, localized } from '../../movement/movements';
import { findGuidedMovement } from '../../movement/regionMovements';
import { areaStage } from '../../movement/stillStage';
import { expandStructureIds, structureIdsOf } from '../../narrowing/muscles';
import { meshNamesOfStructuresIn } from '../../regions/regionMap';
import { LEGACY_FLOW_REGION } from '../../regions/registry';
import type { RegionKey } from '../../regions/registry';
import { narrowingModeFor } from '../../narrowing/mode';
import { narrowingRegion } from '../../narrowing/regionData';
import { approxAreaIds } from '../../narrowing/approxArea';
import { questionText } from '../../narrowing/bank';
import { structureQuestionText } from '../../narrowing/structureBank';
import type { Category } from '../../narrowing/structureBank';
import { evaluateLive } from '../../narrowing/live';
import type { LiveState } from '../../narrowing/live';
import { regionLabel, sideOfRegion } from '../../regions/labels';
import { useSession } from '../../store/session';
import { liveInput } from '../../flow/live';
import { currentTraceEvidence } from '../../trace/evidence';
import { TraceGuidance } from '../../trace/TraceGuidance';
import type { HistoryEntry } from '../../store/session';
import { useT } from '../../store/settings';
import { radius } from '../../theme';
import type { CameraPreset } from '../../components/body3d/cameraRig';
import { SceneSheetContent, useSceneStep } from '../../ui/SceneSheetContent';
import { useTheme } from '../../ui/ThemeProvider';
import { StatusCard } from '../../care/StatusCard';
import { ExplanationCard } from '../../care/report/ExplanationCard';
import { ReportCard } from '../../care/report/ReportCard';
import { StructureCard } from '../../care/report/StructureCard';
import { SummaryAccordion } from '../../care/report/SummaryAccordion';
import type { Palette } from '../../ui/theme';

/** Upper-body camera for the result (right-side values; the left side mirrors them): front-oblique, or from behind. */
const FRONT: CameraPreset = { position: [-0.55, 1.35, 1.35], target: [-0.12, 1.25, 0], fov: 45, zoom: 1 };
const BACK: CameraPreset = { position: [-0.55, 1.35, -1.35], target: [-0.12, 1.25, 0], fov: 45, zoom: 1 };

/** The names of the movements and questions behind a candidate, in the current language. */
function evidenceName(id: string): string {
  const m = findGuidedMovement(id);
  const region = narrowingRegion(useSession.getState().selection?.regionId);
  return m ? localized(m.name) : questionText(id, undefined, region) ?? structureQuestionText(id, undefined, region) ?? id;
}

/** The answer of a history entry in words: yes, no, not sure, or the movement result. Skipped and not sure are both unknown. */
function answerWords(entry: HistoryEntry, t: ReturnType<typeof useT>): string {
  if (entry.label === 'unknown') return t('answer.notSure');
  if (entry.kind === 'question') return entry.label === 'yes' ? t('answer.yes') : t('answer.no');
  const names: Record<string, string> = { noPain: t('movement.noPain'), pain: t('movement.pain'), weak: t('movement.weak'), couldNot: t('movement.couldNot') };
  return entry.label.split('+').map((p) => names[p] ?? p).join(', ');
}

/** "Review answers": every current answer in the order given, each with a Change button that reopens that question. */
function ReviewAnswers({ entries }: { entries: HistoryEntry[] }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  if (entries.length === 0) return null;
  return (
    <View style={styles.review}>
      <AppText variant="h3" color={colors.text}>
        {t('live.reviewAnswers')}
      </AppText>
      <AppText variant="secondary" color={colors.text}>
        {t('live.reviewHint')}
      </AppText>
      {entries.map((e) => (
        <Pressable key={e.seq} accessibilityRole="button" accessibilityLabel={`${t('live.change')}: ${evidenceName(e.id)}`} onPress={() => router.push(`/report/movement?review=${e.id}` as never)} style={styles.reviewRow}>
          <View style={styles.col}>
            <AppText variant="secondary" color={colors.text} style={styles.bold}>
              {evidenceName(e.id)}
            </AppText>
            <AppText variant="secondary" color={colors.text}>
              {answerWords(e, t)}
            </AppText>
          </View>
          <AppText variant="secondary" color={colors.accentText} style={styles.bold}>
            {t('live.change')}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Mode A: a region with no guided movements is narrowed by questions only. There, whatever the questions cannot separate goes to a
 * doctor, so reaching one is the screen's main action (team decision 2026-11-29). The four regions with movements keep the note.
 */
export function questionsOnly(region: RegionKey): boolean {
  return narrowingModeFor(region) === 'A_only';
}

/** A doctor is suggested when the candidates are one cluster, when none stands out, or when the best match is only Low. */
export function suggestDoctorLive(s: LiveState | null): boolean {
  if (s?.outcome === 'category') return true; // not a muscle problem, or unclear: a doctor or physio
  return !s || s.candidates.length === 0 || s.cluster || s.candidates[0].band === 'low';
}

/**
 * Mode A's main action. A "not a muscle problem" or unclear category result is not this: it keeps its own text and the physio button.
 */
export function doctorIsMainAction(s: LiveState | null, region: RegionKey): boolean {
  return s?.outcome !== 'category' && questionsOnly(region) && suggestDoctorLive(s);
}

/** "The questions could not tell these apart" is only true when there are muscles to tell apart. */
export function mainActionText(s: LiveState | null): 'result.questionsCannotSeparate' | 'result.suggestDoctor' {
  return s && s.candidates.length > 0 ? 'result.questionsCannotSeparate' : 'result.suggestDoctor';
}

/**
 * Result (design P13): "Muscles that may be involved. Not a diagnosis. Estimate", tinted on the body with a label for each.
 * It shows EXACTLY what the live strip showed last (the state kept in the session store): nothing is computed again, so
 * the two cannot drift. The patient gets a list by name with a short "why", each with its qualitative level word and a
 * three-segment meter (Taha's decisions, 2026-12-05): no number, no percent, no condition, nothing numbered.
 * Laid out as four cards: care level and next step, structures that may be involved, the explanation, and the summary.
 * Reachable only after the verdict SAFE.
 */
export default function Result() {
  // The body, and its fallback narrowing from the stored answers, only exist once the guard has confirmed the saved SAFE verdict.
  return (
    <SafeGuard>
      <ResultBody />
    </SafeGuard>
  );
}

export function ResultBody({ initial }: { initial?: HandoffChoice }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const t = useT();
  const saved = useSession((s) => s.liveState);
  const history = useSession((s) => s.history);
  const sel = useSession((s) => s.selection);
  // Only if the screen is opened without a live run (a direct link): evaluate once, from the stored answers.
  const fallback = useMemo<LiveState | null>(() => {
    if (saved) return null;
    const input = liveInput(useSession.getState());
    return input ? evaluateLive(input) : null;
  }, [saved]);
  const state = saved ?? fallback;
  const candidates = state?.candidates ?? [];
  const categoryResult = state?.outcome === 'category' ? state.categoryResult : null;
  const approxCategory = categoryResult && categoryResult !== 'UNCLEAR' ? (categoryResult as Category) : null;
  const sideNow = sideOfRegion(sel?.regionId) ?? 'right'; // render-only default: a disabled region never gets here (SafeGuard)
  const region = narrowingRegion(sel?.regionId) ?? LEGACY_FLOW_REGION; // render-only default, as for the side
  const ids = useMemo(
    () => (approxCategory ? approxAreaIds(approxCategory, sideNow, sel?.subRegionId ?? null, region) : candidates.map((c) => c.muscleId)),
    [state], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const categoryName = useCategoryName();
  const leadCategories = (state?.structure.categories ?? []).filter((c) => c.strength > 0).filter((c) => (approxCategory ? c.category === approxCategory : categoryResult === 'UNCLEAR' ? true : c.category === state?.structure.leader));
  const where = sel ? regionLabel(sel.regionId, sel.subRegionId) : null;
  // shown by name, never in the order of the match (CLAUDE.md section 3: nothing ordered by score reaches a patient)
  const byName = (a: string, b: string) => a.localeCompare(b);
  const listed = [...candidates].sort((a, b) => byName(muscleName(a.muscleId, region), muscleName(b.muscleId, region)));
  const listedCategories = [...leadCategories].sort((a, b) => byName(categoryName(a.category), categoryName(b.category)));
  const side = sideOfRegion(sel?.regionId) ?? 'right';
  const behind = sel?.subRegionId === 'back' || sel?.subRegionId === 'scapular';
  const doctor = suggestDoctorLive(state);
  const routine = useSession((s) => s.gateVerdict === 'SAFE' && s.gateOutput?.level === 'ROUTINE');
  // a soft success pulse once when a safe, routine result appears (guarded: no haptics, no effect)
  useEffect(() => { if (routine) void successHaptic(); }, [routine]);
  const gateVerdict = useSession((s) => s.gateVerdict);
  const gateLevel = useSession((s) => s.gateOutput?.level);
  const [uploadedIntakeId, setUploadedIntakeId] = useState<string | null>(null);
  const onAssessmentSent = useCallback((id: string) => setUploadedIntakeId(id), []);
  const toDoctor = doctorIsMainAction(state, region);
  // the same full-screen body as every other step of the flow (report/_layout draws it); this screen only says what to show on it
  const sex = useSession((s) => s.sex) ?? 'male';
  // the possible muscles named next to the body with their level, in every region (Taha's decision, 2026-12-05)
  const levels = approxCategory ? undefined : Object.fromEntries(candidates.map((c) => [c.muscleId, c.band]));
  const stillLevels = levels && candidates.length > 0
    ? Object.fromEntries(expandStructureIds(region, ids, sideOfRegion(sel?.regionId)).map((id) => [id, 'moderate' as const])) : undefined;
  const stillLabels = approxCategory ? [] : candidates.map((c) => ({
    id: c.muscleId,
    name: muscleName(c.muscleId, region),
    meshNames: meshNamesOfStructuresIn(region, structureIdsOf(region, c.muscleId, sideOfRegion(sel?.regionId))),
    level: c.band,
  }));
  useSceneStep({
    stepKey: 'result',
    mode: 'questions',
    progress: { label: t('result.title'), value: 1 },
    stage: region === LEGACY_FLOW_REGION
      ? { movement: MOVEMENTS[0], side, paused: true, autoFocus: false, highlightIds: ids, approx: approxCategory !== null, cameraPreset: behind ? BACK : FRONT,
        ...(ids.length > 0 ? { labelIds: ids } : {}), ...(levels && candidates.length > 0 ? { levels } : {}) }
      : areaStage(region, side, sex, expandStructureIds(region, ids, sideOfRegion(sel?.regionId)), 'result', stillLevels, stillLabels),
  });

  // the "why" of a candidate or a structure type in plain words (existing text only)
  const whyLines = (c: { matched: string[]; unmatched: string[] }) => [
    c.matched.length > 0 ? t('live.matched', { items: c.matched.map(evidenceName).join(', ') }) : t('live.noWhy'),
    ...(c.unmatched.length > 0 ? [t('live.unmatched', { items: c.unmatched.map(evidenceName).join(', ') })] : []),
  ];
  // muscles a pain trace could not tell apart: only muscles already listed are named, the note never adds one
  const traceNotes = (categoryResult ? [] : currentTraceEvidence()?.clusters ?? [])
    .map((group) => ({ key: group.join('|'), names: listed.filter((c) => group.includes(c.muscleId)).map((c) => muscleName(c.muscleId, region)) }))
    .filter((g) => g.names.length > 1);
  const explained = categoryResult === 'UNCLEAR' || (!categoryResult && !!state?.cluster) || traceNotes.length > 0;
  const active = history.filter((h) => !h.supersededAt);
  const hasNext = toDoctor || (doctor && !categoryResult) || !routine || !!state?.stop;

  return (
    <>
      <SceneSheetContent contentKey="result" onBack={() => router.back()}>
        {/* 1. Care level and the next step (existing guidance only) */}
        <StatusCard verdict={gateVerdict} level={gateLevel} enter>
          {hasNext ? (
            <>
              {toDoctor ? (
                <AppText variant="bodyStrong" color={colors.text} accessibilityRole="alert">{t(mainActionText(state))}</AppText>
              ) : doctor && !categoryResult ? (
                <AppText variant="body" color={colors.text}>{t('result.suggestDoctor')}</AppText>
              ) : null}
              {!routine ? <AppText variant="bodyStrong" color={colors.text}>See a doctor in the next few days.</AppText> : null}
              {state?.stop ? (
                <AppText variant="secondary" color={colors.safe} style={styles.bold}>
                  {t('live.enough')}
                </AppText>
              ) : null}
            </>
          ) : null}
        </StatusCard>
        <CautionStrip text={t('moveSafely')} />
        <AutoUploadNotice onSent={onAssessmentSent} />
        <DescriptionUpload intakeId={uploadedIntakeId} />
        {/* 2. Structures that may be involved: one card each, by name, never in the order of the match */}
        <ReportCard title={t('result.title')} index={1} testID="structures-card">
          <NarrowingChips />
          {categoryResult ? null : candidates.length === 0 ? (
            <AppText variant="body" color={colors.text}>
              {t('result.none')}
            </AppText>
          ) : (
            <>
              {state?.provisional ? (
                <AppText variant="secondary" color={colors.text} style={styles.bold}>
                  {t('live.possibleSoFar')}
                </AppText>
              ) : null}
              {state?.structure.leader && !state.provisional ? <AppText variant="bodyStrong" color={colors.text}>{categoryName(state.structure.leader)}</AppText> : null}
              {where ? (
                <AppText variant="secondary" color={colors.muted}>
                  {where}
                </AppText>
              ) : null}
            </>
          )}
          {categoryResult
            ? listedCategories.map((c, i) => <StructureCard key={c.category} name={categoryName(c.category)} lines={whyLines(c)} index={1 + i} />)
            : listed.map((c, i) => <StructureCard key={c.muscleId} name={muscleName(c.muscleId, region)} level={c.band} lines={whyLines(c)} index={1 + i} />)}
          {categoryResult && approxCategory && leadCategories.length > 0 ? (
            <AppText variant="secondary" color={colors.text}>
              {t('live.approxNote')}
            </AppText>
          ) : null}
        </ReportCard>
        {/* 3. Plain-language explanation: no asynchronous phrasing on this screen, so the existing text shows at once */}
        {explained ? (
          <ExplanationCard index={2} loading={false}>
            {/* A joint, bone or nerve result has no "may not be a muscle problem" warning (Taha's decision, 2026-12-05): the AI chat
                asks that type's follow-up questions instead. An unclear result keeps its own wording. */}
            {categoryResult === 'UNCLEAR' ? (
              <>
                <AppText variant="bodyStrong" color={colors.text}>{categoryName('UNCLEAR')}</AppText>
                <AppText variant="body" color={colors.text}>{t('live.unclearBody')}</AppText>
              </>
            ) : null}
            {!categoryResult && state?.cluster ? (
              <AppText variant="body" color={colors.text}>
                {t('live.clusterNote')}
              </AppText>
            ) : null}
            {traceNotes.map((g) => (
              <AppText key={g.key} variant="body" color={colors.text}>{t('trace.cannotTellApart', { names: g.names.join(', ') })}</AppText>
            ))}
          </ExplanationCard>
        ) : null}
        <TraceGuidance />
        <ReviewAnswers entries={active} />
        {/* 4. Your assessment summary: collapsed by default, above the pinned footer */}
        <SummaryAccordion
          index={3}
          region={where ? { key: 'region', label: t('ux.tappedRegion'), value: where } : null}
          answers={active.map((e) => ({ key: String(e.seq), label: evidenceName(e.id), value: answerWords(e, t) }))}
        />
        <Handoff initial={initial} doctorFirst={toDoctor} doctorLabel={categoryResult ? t('live.talkPhysio') : undefined} />
      </SceneSheetContent>
    </>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  bold: { fontWeight: '700' },
  col: { flex: 1 },
  review: { gap: 8, paddingTop: 4 },
  reviewRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.card, backgroundColor: colors.cardFill, borderWidth: 1, borderColor: colors.line },
});
