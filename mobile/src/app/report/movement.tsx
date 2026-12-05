import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, BackHandler } from 'react-native';
import { AppText } from '../../components/AppText';
import { Button } from '../../components/Button';
import type { TKey } from '../../i18n';
import { activeHistory, firstOpenStep, goBackDurable, seedLiveState, LIVE_RESULT_ROUTE, liveSteps, nextStepIndex, stepIndexOf, submitMovementDurable, submitQuestionDurable, totalSteps } from '../../flow/live';
import type { LiveOutcome } from '../../flow/live';
import { SafeGuard } from '../../flow/SafeGuard';
import { MOVEMENTS, localized } from '../../movement/movements';
import { guidedMovementById, isStatic, movementsFor } from '../../movement/regionMovements';
import { areaStage, stillStage } from '../../movement/stillStage';
import { expandStructureIds, muscleName, structureIdsOf } from '../../narrowing/muscles';
import type { GuidedMovement } from '../../movement/regionMovements';
import { canPinpoint, elsewhereId, newPin, painZoneAnswer, pinAnswer, pinReduce, recordPainZones, locationFields, pinVisuals, shouldAskPainZones, zoneForPick } from '../../movement/painZones';
import type { PainZoneAnswer, PinAction, PinState } from '../../movement/painZones';
import type { PickResult } from '../../components/body3d/Body3D';
import { anchorFor } from '../../regions/subregion';
import { buildMovementResult } from '../../movement/result';
import type { Feel } from '../../movement/result';
import { discriminatorQuestions } from '../../narrowing/bank';
import { structureQuestions } from '../../narrowing/structureBank';
import { answered, unknown } from '../../questions/answer';
import { meshNamesOfStructuresIn, structureIdOfMesh, structuresIn } from '../../regions/regionMap';
import { LEGACY_FLOW_REGION, regionKeyOf } from '../../regions/registry';
import { sideOfRegion } from '../../regions/labels';
import { useSession } from '../../store/session';
import type { HistoryEntry } from '../../store/session';
import { useT } from '../../store/settings';
import { PAIN_ZONE_STEP, chatUiEnabled } from '../../chat/config';
import { feelFromIds, movementFeelLive, movementTryLive, narrowingLive, painPinLive, painZoneLive } from '../../chat/liveAdapters';
import { MovementNote } from '../../chat/MovementNote';
import { NOT_SURE_ID, QuestionBlock } from '../../chat/live/QuestionBlock';
import { submitWriteIn } from '../../chat/live/writeInFlow';
import type { ChatQuestion } from '../../chat/types';
import { BotBubble, ChipRow } from '../../ui/chat';
import { Chip } from '../../ui/Chip';
import { SceneSheetContent, useSceneStep } from '../../ui/SceneSheetContent';
import { useScene } from '../../ui/scene';
import { useTheme } from '../../ui/ThemeProvider';

type Key = 'noPain' | 'pain' | 'weak' | 'couldNot' | 'unsure';
const FEEL: { key: Key; label: TKey }[] = [
  { key: 'noPain', label: 'movement.noPain' },
  { key: 'pain', label: 'movement.pain' },
  { key: 'weak', label: 'movement.weak' },
  { key: 'couldNot', label: 'movement.couldNot' },
  { key: 'unsure', label: 'answer.notSure' },
];

/** What a stored movement answer looked like, to show it selected again when the question is shown a second time. */
function pickedFrom(entry: HistoryEntry | null): Set<Key> {
  const m = entry?.movement;
  if (!m) return new Set();
  if (m.state === 'unknown') return new Set(entry?.label === 'unknown' ? ['unsure' as Key] : []);
  const out = new Set<Key>();
  if (m.painful) out.add('pain');
  if (m.weak) out.add('weak');
  if (m.unableToDo) out.add('couldNot');
  if (out.size === 0) out.add('noPain');
  return out;
}

/**
 * The live screen: movements and questions in one place, laid out to be seen at a glance WITHOUT scrolling: a slim header, one slim
 * strip with the demo and caution messages, the 3D model (about 40 to 45 percent of the height, it shrinks if the card needs
 * more), a compact strip of the possible muscles, and the question card with its answer chips pinned at the bottom. Only the
 * question text can scroll inside the card; the answer buttons are always on screen.
 *
 * After every answer, "Not sure" and "Skip" included, the Severity Gate runs again and the narrowing is recomputed (flow/live.ts).
 * Back goes to the previous question and recomputes everything from the answers that remain.
 * "Not sure" and "Skip" are stored as state "unknown", never as "no". Only after the verdict SAFE.
 */
export default function LiveScreen() {
  // The body (and its seed of the possible muscles) is only created once the guard has confirmed the saved SAFE verdict.
  return (
    <SafeGuard routineOnly>
      <LiveScreenBody />
    </SafeGuard>
  );
}

function LiveScreenBody() {
  const t = useT();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ review?: string }>();
  const mode = useSession((s) => s.mode);
  const selection = useSession((s) => s.selection);
  const savedState = useSession((s) => s.liveState);
  // before the first answer the possible muscles already exist (seeded from the tapped area), so the model is highlighted at once
  // The screen can stay mounted while the patient changes the selected region. Rebuild the provisional candidates from that
  // selection until the first saved narrowing state exists; otherwise the model keeps the previous region's initial highlight.
  const liveState = useMemo(() => savedState ?? seedLiveState(), [savedState, selection, mode]);
  const side = sideOfRegion(selection?.regionId) ?? 'right'; // render-only default: a disabled region never gets here (SafeGuard)
  const steps = useMemo(() => liveSteps(mode ?? 'region'), [mode]);
  const total = totalSteps(mode ?? 'region');
  const questionRegion = selection ? regionKeyOf(selection.regionId) : LEGACY_FLOW_REGION;
  const questions = useMemo(() => [...structureQuestions(undefined, questionRegion), ...discriminatorQuestions(undefined, questionRegion)], [t, questionRegion]);
  const reviewIndex = params.review ? stepIndexOf(mode ?? 'region', params.review) : -1;
  // continue where the patient left off (the answers are in the session), not from the start
  const [index, setIndex] = useState(() =>
    reviewIndex >= 0
      ? reviewIndex
      : firstOpenStep(steps, useSession.getState().movementResults.map((m) => m.movementId), useSession.getState().answers.map((a) => a.questionId), useSession.getState().liveState?.muscleAllowed === true),
  );
  const [phase, setPhase] = useState<'try' | 'feel' | 'where'>('try');
  // the feelings picked while the dev-only "Where did you feel it?" step is shown: the movement answer is saved after it, unchanged
  const [pendingFeel, setPendingFeel] = useState<string[] | null>(null);
  // "Where did you feel it?": the spots tapped on the body (dev-only, UI-side). `showList` = the chips fallback, asked for; a screen reader gets the chips at once.
  const [pin, setPin] = useState<PinState>(newPin);
  const [pinVersion, setPinVersion] = useState(0);
  const [showList, setShowList] = useState(false);
  const [screenReader, setScreenReader] = useState(false);
  const whereSaved = useRef(false); // the zone step saves the movement answer once, however often Done is tapped
  useEffect(() => {
    // only needed for the zone step; tolerate an environment without these (the test mocks of AccessibilityInfo)
    if (!PAIN_ZONE_STEP) return;
    void AccessibilityInfo.isScreenReaderEnabled?.()?.then(setScreenReader);
    const sub = AccessibilityInfo.addEventListener?.('screenReaderChanged', setScreenReader);
    return () => sub?.remove();
  }, []);
  const [picked, setPicked] = useState<Set<Key>>(new Set());
  const [prefill, setPrefill] = useState<HistoryEntry | null>(() => (reviewIndex >= 0 ? activeHistory().find((h) => h.id === params.review) ?? null : null));
  const [finished, setFinished] = useState(() => reviewIndex < 0 && useSession.getState().liveState?.stop === true);
  const [reviewing, setReviewing] = useState(reviewIndex >= 0);
  const [cameraNote, setCameraNote] = useState(false);
  const [lieDownOk, setLieDownOk] = useState('');
  // the movements of the chosen spot's region (the shoulder when no spot is chosen yet); a region with none gets none (fail closed)
  const regionKey = selection ? regionKeyOf(selection.regionId) : LEGACY_FLOW_REGION;
  const otherRegion = regionKey && regionKey !== LEGACY_FLOW_REGION ? regionKey : null;
  const [lastMovement, setLastMovement] = useState<GuidedMovement>(() => movementsFor(regionKey)[0] ?? MOVEMENTS[0]);
  // true while an answer is being saved: further taps are ignored so one answer is never saved twice
  const saving = useRef(false);

  // opened from "Review answers": show that question again with the current answer selected
  useEffect(() => {
    if (reviewIndex < 0) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opening a review link resets the screen to that question
    setIndex(reviewIndex);
    setFinished(false);
    setReviewing(true);
    const entry = activeHistory().find((h) => h.id === params.review) ?? null;
    setPrefill(entry);
    setPicked(entry?.kind === 'movement' ? pickedFrom(entry) : new Set());
    setPhase(entry?.kind === 'movement' ? 'feel' : 'try');
  }, [params.review]); // eslint-disable-line react-hooks/exhaustive-deps

  const step = steps[Math.min(index, steps.length - 1)];
  const onMovement = step.kind === 'movement' && !finished;
  const current: GuidedMovement = step.kind === 'movement' ? guidedMovementById(regionKey, step.id) ?? movementsFor(regionKey)[0] ?? MOVEMENTS[0] : lastMovement;
  if (step.kind === 'movement' && lastMovement !== current) setLastMovement(current);
  const question = step.kind !== 'movement' ? questions.find((q) => q.questionId === step.id) : undefined;
  // the possible muscles are highlighted from the first screen and follow every answer
  // When the patient pointed at a bone, the bone they pointed at stays highlighted (in the bone layer) until the questions end in a muscle result.
  const tappedBones = useMemo(() => {
    if (selection?.layer !== 'bone') return [];
    const hit = selection.hitStructure && selection.hitStructure.kind === 'bone' ? structureIdOfMesh(selection.hitStructure.meshName, regionKeyOf(selection.regionId) ?? LEGACY_FLOW_REGION) : null;
    if (mode === 'exact') return hit ? [hit] : [];
    return hit ? [hit] : structuresIn(selection.regionId, selection.subRegionId, 'bone').map((x) => x.id);
  }, [selection, mode]);
  // Once narrowing has candidates, keep the muscle layer focused on them even if the original tap was on a bone.
  const showBones = tappedBones.length > 0 && (liveState?.candidates.length ?? 0) === 0;
  const highlightIds = useMemo(() => (showBones ? tappedBones : liveState?.candidates.map((c) => c.muscleId) ?? []), [liveState, showBones, tappedBones]);
  const candidateLevels = useMemo(() => Object.fromEntries((liveState?.candidates ?? []).map((c) => [c.muscleId, c.band])), [liveState]);
  const candidateStructureLevels = useMemo(() => !otherRegion ? {} : Object.fromEntries(Object.entries(candidateLevels).flatMap(([id, level]) =>
    structureIdsOf(otherRegion, id, sideOfRegion(selection?.regionId)).map((structureId) => [structureId, level]))),
  [candidateLevels, otherRegion, selection?.regionId]);
  // the possible muscles named next to the still body with their level, like the shoulder (Taha's decision, 2026-12-05)
  // Only once the muscle questions have started (muscleAllowed): the structure-type questions decide muscle, bone or nerve and never
  // move a muscle's level, so names with a level that cannot change are not shown while they are asked.
  const namesShown = liveState?.muscleAllowed === true && !showBones;
  const stillLabels = useMemo(() => !otherRegion || !namesShown ? [] : (liveState?.candidates ?? []).map((c) => ({
    id: c.muscleId,
    name: muscleName(c.muscleId, otherRegion),
    meshNames: meshNamesOfStructuresIn(otherRegion, structureIdsOf(otherRegion, c.muscleId, sideOfRegion(selection?.regionId))),
    level: c.band,
  })), [liveState, otherRegion, namesShown, selection?.regionId]);

  const resetStep = (entry: HistoryEntry | null) => {
    setPrefill(entry);
    setPicked(entry?.kind === 'movement' ? pickedFrom(entry) : new Set());
    setPhase(entry?.kind === 'movement' ? 'feel' : 'try');
    setCameraNote(false);
    setPendingFeel(null);
    setPin(newPin());
    setShowList(false);
    whereSaved.current = false;
  };

  const handle = (out: LiveOutcome) => {
    if (out.route) {
      router.replace(out.route as never);
      return;
    }
    let next = nextStepIndex(mode ?? 'region', index, out);
    if (reviewing) {
      // after a change: go on to the first question that still has no answer, or back to the result
      const done = new Set(activeHistory().map((h) => h.id));
      const open = steps.findIndex((st) => !done.has(st.id) && !(st.kind === 'structure' && out.state?.muscleAllowed));
      if (out.state?.stop || open < 0) {
        router.replace(LIVE_RESULT_ROUTE as never);
        return;
      }
      setReviewing(false);
      next = open;
    }
    if (next === null) {
      setFinished(true);
      return;
    }
    setIndex(next);
    resetStep(null);
  };

  const leave = () => router.back();
  const confirmLeave = () => Alert.alert(t('live.leaveTitle'), t('live.leaveBody'), [{ text: t('live.stay') }, { text: t('live.leave'), onPress: leave }]);

  /** Back: the previous question again, with everything recomputed from the answers that remain. */
  const previous = useCallback(async () => {
    if (saving.current) return;
    saving.current = true;
    const r = await goBackDurable().finally(() => {
      saving.current = false;
    });
    if (!r.ok) {
      if (r.reason === 'empty') confirmLeave(); // on the first question: confirm before leaving the flow
      return; // after an escalation back does nothing
    }
    if (r.route) {
      router.replace(r.route as never);
      return;
    }
    const idx = r.undone ? stepIndexOf(mode ?? 'region', r.undone.id) : -1;
    if (idx >= 0) setIndex(idx);
    setFinished(false);
    setReviewing(false);
    resetStep(r.undone ?? null);
  }, [mode, t]); // eslint-disable-line react-hooks/exhaustive-deps

  // the Android back button and the back swipe mean "previous question"
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        void previous();
        return true;
      });
      return () => sub.remove();
    }, [previous]),
  );

  /** Saves the answer first (the result of `submit` is only used once the checkpoint has finished), then moves on. */
  const save = async (submit: () => Promise<LiveOutcome>) => {
    if (saving.current) return;
    saving.current = true;
    try {
      handle(await submit());
    } finally {
      saving.current = false;
    }
  };
  const answerMovement = (feel: Feel, label: string, location?: ReturnType<typeof locationFields>) => save(() => submitMovementDurable({ ...buildMovementResult(current.id, feel), ...location }, label));
  const skipMovement = () => void answerMovement({ kind: 'skip' }, 'skip');
  const toggle = (k: Key) => {
    if (k === 'unsure') return void answerMovement({ kind: 'unsure' }, 'unsure');
    if (k === 'noPain') return void answerMovement({ kind: 'felt', pain: false, weak: false, couldNot: false }, 'noPain');
    const next = new Set(picked);
    next.delete('noPain');
    if (next.has(k)) next.delete(k);
    else next.add(k);
    setPicked(next);
  };
  const submitPicked = () => void answerMovement({ kind: 'felt', pain: picked.has('pain'), weak: picked.has('weak'), couldNot: picked.has('couldNot') }, [...picked].join('+'));
  const answerQuestion = (kind: 'yes' | 'no' | 'unsure') => {
    if (!question) return;
    void save(() => submitQuestionDurable(kind === 'yes' ? answered(question, true) : kind === 'no' ? answered(question, false) : unknown(question)));
  };
  const selected = (kind: 'yes' | 'no' | 'unsure') => {
    const a = prefill?.answer;
    if (!a) return false;
    return kind === 'unsure' ? a.state === 'unknown' : a.state === 'answered' && a.value === (kind === 'yes');
  };

  const asked = (liveState ? liveState.structure.asked + liveState.asked : 0) + 1;
  const n = Math.min(asked, total);
  // ---- presentation only: how the shared scene (3D body + sheet) should look for this step ----
  const lieDown = onMovement && needsLieDown(current.id) && lieDownOk !== current.id;
  const sex = useSession((s) => s.sex) ?? 'male';
  // pointing on the body: possible when the movement's zones say which sub-regions they cover; a screen reader or "show a list" gets the chips instead
  const pinMode = onMovement && phase === 'where' && canPinpoint(current, { screenReader, showList });
  const sceneMode = finished || step.kind !== 'movement' ? 'questions' : phase === 'try' || pinMode ? 'moving' : 'feel';
  const stepKey = `${finished ? 'done' : step.kind}-${step.id}${reviewing ? '-review' : ''}`;
  const pinPickRef = useRef<(r: PickResult) => void>(() => undefined);
  /** After "Where?": the SAME movement answer as without this step, with where it hurt saved beside it. */
  const finishWithAnswer = (answer: PainZoneAnswer) => {
    if (whereSaved.current) return; // a second tap on Done saves nothing more
    whereSaved.current = true;
    const feelIds = pendingFeel ?? ['pain'];
    recordPainZones(current.id, answer);
    setPendingFeel(null);
    void answerMovement(feelFromIds(feelIds), feelIds.join('+'), locationFields(regionKey ?? LEGACY_FLOW_REGION, answer));
  };
  const finishWhere = (ids: string[] | null) => finishWithAnswer(painZoneAnswer(ids));
  /** One step of the pointing: the pure state machine decides; when it finishes (Done, or "I cannot point to it" = unknown) the answer is saved. */
  const dispatchPin = (action: PinAction) => {
    const next = pinReduce(pin, action);
    if (next === pin) return;
    setPin(next);
    setPinVersion((v) => v + 1);
    const answer = pinAnswer(next);
    if (answer) finishWithAnswer(answer);
  };
  useEffect(() => {
    pinPickRef.current = (r: PickResult) => {
      const zoneId = zoneForPick(current, side, r);
      if (zoneId) dispatchPin({ type: 'tap', zoneId, point: r.type === 'selection' ? r.selection.point : null });
    };
  });
  // the stage is handed to the scene host only when its key changes, so the tap handler must not capture this render's state: it goes through a ref
  const onPinPick = useCallback((r: PickResult) => pinPickRef.current(r), []);
  const pinpoint = pinMode
    ? {
        focus: isStatic(current) ? stillStage(current, side, sex, false).still!.focus : { point: anchorFor(LEGACY_FLOW_REGION, side, sex), zoom: 2.2, yaw: 0 },
        ...pinVisuals(current, side, pin, pinMode),
        onPick: onPinPick,
      }
    : undefined;
  // Only the shoulder has an animated rig. Every other region shows the still body: the movement's own structures while it is on,
  // otherwise the structures of the possible muscles.
  useSceneStep({
    stepKey,
    mode: lieDown ? 'questions' : sceneMode,
    instruction: onMovement && phase === 'try' && !lieDown ? localized(current.instruction) : null,
    progress: { label: t('scene.phaseMove', { n, total }), value: n / total },
    stage: otherRegion
      ? onMovement && isStatic(current)
        ? { side, paused: true, autoFocus: false, highlightIds: [], still: stillStage(current, side, sex, true).still, pinpoint }
        : areaStage(otherRegion, side, sex, expandStructureIds(otherRegion, highlightIds, sideOfRegion(selection?.regionId)), step.id, candidateStructureLevels, stillLabels)
      : { movement: current as Exclude<GuidedMovement, { kind: 'static' }>, side, paused: !onMovement || lieDown, highlightIds, autoFocus: !onMovement, levels: candidateLevels, pinpoint,
        // the shoulder names its possible muscles next to the body while the questions are asked (Taha's decision, 2026-12-05)
        ...(!onMovement && namesShown && highlightIds.length > 0 ? { labelIds: highlightIds } : {}) },
  });
  // the animation has played once: show the answers (the sheet opens by itself unless the patient has moved it)
  const played = useScene((st) => st.playedNonce);
  const baseline = useRef(played);
  useEffect(() => {
    baseline.current = useScene.getState().playedNonce;
  }, [stepKey]);
  useEffect(() => {
    if (played > baseline.current && onMovement && phase === 'try') setPhase('feel');
  }, [played]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!mode) return <Redirect href="/report/fork" />;

  // new chat UI: the yes/no question after a movement (a narrowing or structure question), drawn as a chat question. Same saves.
  const qLive = chatUiEnabled() && !finished && step.kind !== 'movement' && question ? narrowingLive(question, { yes: t('answer.yes'), no: t('answer.no') }) : null;
  // new chat UI: the two movement steps. Try: "I tried it" or Skip. Feel: what was felt (several can be picked), Not sure, Skip. Same saves.
  const onMove = chatUiEnabled() && !finished && step.kind === 'movement' && !lieDown;
  const tryLive = onMove && phase === 'try' ? movementTryLive({ id: current.id, name: localized(current.name), instruction: tryInstruction(current, t('movement.startPosition')) }, { tried: t('movement.tried') }, { label: t('followUp.placeholderTag') }) : null;
  const feelLive = onMove && phase === 'feel' ? movementFeelLive({ id: current.id, name: localized(current.name) }, { title: t('movement.feelTitle'), noPain: t('movement.noPain'), pain: t('movement.pain'), weak: t('movement.weak'), couldNot: t('movement.couldNot') }) : null;
  const whereLive = onMove && phase === 'where' && !pinMode && current.pain_zones?.length ? painZoneLive({ id: current.id, name: localized(current.name) }, current.pain_zones.map((z) => ({ id: z.id, label: localized(z.label) })), t('movement.whereTitle'), { label: t('followUp.placeholderTag') }) : null;
  /** After "Where?": remember the zones (UI-side only; Not sure and Skip = unknown), then save the SAME movement answer as without this step. */
  const zoneLabel = (id: string) => (id === elsewhereId(current.region) ? t('movement.whereElsewhere') : localized(current.pain_zones?.find((z) => z.id === id)?.label ?? { en: id, ur: id, roman: id }));
  const pinLive = onMove && pinMode
    ? painPinLive(
        { id: current.id, name: localized(current.name) },
        pin.candidate ? 'confirm' : pin.points.length > 0 || pin.spreads ? 'more' : 'tap',
        pinVersion,
        pin.candidate ? `${zoneLabel(pin.candidate.zoneId)}
${t('movement.whereConfirm')}` : pin.points.length > 0 || pin.spreads ? t('movement.whereMore') : t('movement.whereTap'),
        pin.candidate
          ? [{ id: 'yes', label: t('movement.whereYes') }, { id: 'adjust', label: t('movement.whereAdjust') }]
          : pin.points.length > 0 || pin.spreads
            ? [...(pin.spreads ? [] : [{ id: 'spreads', label: t('movement.whereSpreads') }]), { id: 'done', label: t('live.done') }]
            : [{ id: 'cant', label: t('movement.whereCant') }, { id: 'list', label: t('movement.whereList') }],
        { label: t('followUp.placeholderTag') },
      )
    : null;
  const onPinChoose = (id: string | null, source: string) => {
    if (source !== 'chip') return dispatchPin({ type: 'cant' }); // Not sure / Skip: unknown, never "none"
    if (id === 'yes') return dispatchPin({ type: 'confirm' });
    if (id === 'adjust') return dispatchPin({ type: 'adjust' });
    if (id === 'spreads') return dispatchPin({ type: 'spreads' });
    if (id === 'done') return dispatchPin({ type: 'done' });
    if (id === 'cant') return dispatchPin({ type: 'cant' });
    if (id === 'list') setShowList(true);
  };
  const feelMany = (ids: string[]) => {
    if (shouldAskPainZones(current, ids)) {
      setPendingFeel(ids); // not saved yet: the gate still runs once, after the zones, with the same movement answer
      setPhase('where');
      return;
    }
    return void answerMovement(feelFromIds(ids), ids.join('+')); // "noPain" alone gives no pain, not weak, could do it, as before
  };
  /**
   * Words typed under the open question. Flags off: exactly the old behaviour (Not sure + a bubble, no network). Flags on: the write-in
   * flow. Only the yes/no question can be matched; the movement steps (what you felt, where, pointing) take several answers, so their
   * words are never sent and never turned into an answer: the step is Not sure and the patient is told to use the buttons.
   */
  const freeText = (chat: ChatQuestion, text: string, on: { confirmed?: (optionId: string) => void; unknown: () => void }) =>
    void submitWriteIn({ question: chat, regionId: selection?.regionId, recordConfirmed: on.confirmed ?? (() => undefined), recordUnknown: on.unknown },
      text, () => { on.unknown(); useScene.getState().addFreeText(text); });
  const qSelected = selected('yes') ? 'yes' : selected('no') ? 'no' : selected('unsure') ? NOT_SURE_ID : null;

  return (
    <SceneSheetContent
      contentKey={stepKey}
      ownIds={[step.id]}
      onBack={previous}
      chat={
        qLive
          ? { question: qLive.chat, onFreeText: (text) => freeText(qLive.chat, text, { confirmed: (id) => answerQuestion(id === 'yes' ? 'yes' : 'no'), unknown: () => answerQuestion('unsure') }) }
          : pinLive
            ? { question: pinLive.chat, onFreeText: (text) => freeText(pinLive.chat, text, { unknown: () => dispatchPin({ type: 'cant' }) }) }
            : whereLive
            ? { question: whereLive.chat, onFreeText: (text) => freeText(whereLive.chat, text, { unknown: () => finishWhere(null) }) }
            : feelLive
            ? { question: feelLive.chat, onFreeText: (text) => freeText(feelLive.chat, text, { unknown: () => void answerMovement({ kind: 'unsure' }, 'unsure') }) }
            : tryLive
              ? { question: tryLive.chat }
              : undefined
      }
    >
      {finished ? (
        <>
          <BotBubble>{t('live.enough')}</BotBubble>
          <Button label={t('live.seeResult')} onPress={() => router.replace(LIVE_RESULT_ROUTE as never)} />
        </>
      ) : step.kind === 'movement' && lieDown ? (
        <>
          <BotBubble tone="caution">{t('scene.lieDown')}</BotBubble>
          <Button label={t('common.continue')} onPress={() => setLieDownOk(current.id)} />
        </>
      ) : tryLive ? (
        <>
          <MovementNote />
          <QuestionBlock key={`${stepKey}-try`} lq={tryLive} onChoose={(_id, source) => (source === 'chip' ? setPhase('feel') : skipMovement())} />
          <AppText variant="secondary" color={colors.caution}>
            {t('moveSafely')}
          </AppText>
          {isStatic(current) ? <AppText variant="secondary" color={colors.caution}>{localized(current.caution)}</AppText> : null}
          {current.cameraMeasurable ? (
            <ChipRow>
              <Chip label={cameraNote ? t('movement.cameraNote') : t('movement.camera')} onPress={() => setCameraNote(true)} />
            </ChipRow>
          ) : null}
        </>
      ) : pinLive ? (
        <QuestionBlock key={`${stepKey}-pin-${pinLive.chat.id}`} lq={pinLive} onChoose={onPinChoose} />
      ) : whereLive ? (
        <QuestionBlock key={`${stepKey}-where`} lq={whereLive} onChoose={() => finishWhere(null)} onChooseMany={finishWhere} />
      ) : feelLive ? (
        <QuestionBlock
          key={`${stepKey}-feel`}
          lq={feelLive}
          selectedIds={[...picked].filter((k) => k !== 'unsure')}
          selectedId={picked.has('unsure') ? NOT_SURE_ID : null}
          onChoose={(_id, source) => (source === 'skip' ? skipMovement() : void answerMovement({ kind: 'unsure' }, 'unsure'))}
          onChooseMany={feelMany}
        />
      ) : step.kind === 'movement' && phase === 'try' ? (
        <>
          <BotBubble>
            <AppText variant="bodyStrong">{localized(current.name)}</AppText>
            {isStatic(current) ? <AppText variant="secondary">{`${t('movement.startPosition')}: ${localized(current.startPosition)}`}</AppText> : null}
            <AppText variant="secondary">{localized(current.instruction)}</AppText>
            <AppText variant="secondary" color={colors.caution}>
              {t('moveSafely')}
            </AppText>
            {isStatic(current) ? <AppText variant="secondary" color={colors.caution}>{localized(current.caution)}</AppText> : null}
          </BotBubble>
          {current.cameraMeasurable ? (
            <ChipRow>
              <Chip label={cameraNote ? t('movement.cameraNote') : t('movement.camera')} onPress={() => setCameraNote(true)} />
            </ChipRow>
          ) : null}
          <ChipRow>
            <Chip large selected label={t('movement.tried')} onPress={() => setPhase('feel')} />
            <Chip large label={t('movement.skip')} onPress={skipMovement} />
          </ChipRow>
        </>
      ) : step.kind === 'movement' ? (
        <>
          <BotBubble>
            <AppText variant="bodyStrong">{localized(current.name)}</AppText>
            <AppText variant="secondary">{t('movement.feelTitle')}</AppText>
          </BotBubble>
          <ChipRow>
            {FEEL.map((f) => (
              <Chip key={f.key} large label={t(f.label)} selected={picked.has(f.key)} onPress={() => toggle(f.key)} />
            ))}
            <Chip large label={t('movement.skip')} onPress={skipMovement} />
          </ChipRow>
          {picked.size > 0 ? <Button label={t('live.done')} onPress={submitPicked} /> : null}
        </>
      ) : qLive ? (
        <QuestionBlock key={stepKey} lq={qLive} selectedId={qSelected} onChoose={(optionId, source) => answerQuestion(source !== 'chip' ? 'unsure' : optionId === 'yes' ? 'yes' : 'no')} />
      ) : question ? (
        <>
          <BotBubble>{question.text}</BotBubble>
          <ChipRow>
            <Chip large label={t('answer.yes')} selected={selected('yes')} onPress={() => answerQuestion('yes')} />
            <Chip large label={t('answer.no')} selected={selected('no')} onPress={() => answerQuestion('no')} />
            <Chip large label={t('answer.notSure')} selected={selected('unsure')} onPress={() => answerQuestion('unsure')} />
            <Chip large label={t('movement.skip')} onPress={() => answerQuestion('unsure')} />
          </ChipRow>
        </>
      ) : null}
    </SceneSheetContent>
  );
}

/** A leg movement the patient should do lying down (none in the shoulder set yet). */
const needsLieDown = (id: string) => /straight.?leg/i.test(id);

/** The instruction of the chat "try" step: a static movement adds its start position in front (the body does not show it). */
function tryInstruction(m: GuidedMovement, startLabel: string): string {
  return isStatic(m) ? `${startLabel}: ${localized(m.startPosition)}
${localized(m.instruction)}` : localized(m.instruction);
}
