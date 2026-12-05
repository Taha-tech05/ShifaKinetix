import { useContext, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useT } from '../../store/settings';
import { BotBubble, UserBubble } from '../../ui/chat';
import { Chip } from '../../ui/Chip';
import { SceneHostContext, useScene } from '../../ui/scene';
import { useTheme } from '../../ui/ThemeProvider';
import { font } from '../../ui/theme';
import { enterDown } from '../../ui/motion';
import { enforceChatRules } from '../adapters';
import { chatLog } from '../devLog';
import type { LiveQuestion } from '../liveAdapters';
import { STREAM_RED_FLAG } from '../config';
import { TYPING_UI_MS } from '../motion';
import { DotsRow } from '../TypingIndicator';
import { useResettableLock } from '../useOnceLock';
import { useReduceMotion } from '../useReduceMotion';
import { StreamingText, streamDuration } from './StreamingText';

export const NOT_SURE_ID = '__not_sure';
export const SKIP_ID = '__skip';
export type ChooseSource = 'chip' | 'not_sure' | 'skip';

interface Props {
  lq: LiveQuestion;
  /** What is saved for this question, to show it as selected: an option id, NOT_SURE_ID, SKIP_ID or null/undefined for nothing. */
  selectedId?: string | null;
  /** The old screen let the patient change this answer: once answered it shows as the patient's bubble with a Change control. */
  changeable?: boolean;
  disabled?: boolean;
  /**
   * Saves the answer exactly as the old screen did: the option id for a chip, null for Not sure and Skip (both mean unknown).
   * Inside the shared sheet it is called when the patient presses Send; with no message box around (older screens, tests) at once on the tap.
   */
  onChoose: (optionId: string | null, source: ChooseSource) => void;
  /** Questions that take several answers at once (what the patient felt in a movement): the picked ids, saved by Send. */
  onChooseMany?: (ids: string[]) => void;
  /** The saved answers of a multiple-answer question, shown as selected (back navigation). */
  selectedIds?: string[];
  /** More lines inside the assistant's bubble under the question (a hint, an explanation). */
  extra?: React.ReactNode;
  /** Stream the question in word by word. Default: yes, except for red-flag questions and with reduce motion. */
  stream?: boolean;
  reduceMotion?: boolean;
}

/**
 * One question in the chat, like the reference: the assistant's message (streams in), then a wrapping row of answer pills under it.
 * Tapping a chip puts that answer into the message box (it is not saved yet); Send saves it. Not sure and Skip are quieter chips at the
 * end of the same row (they wrap onto the next line when the row is full). Only the options the question really has are drawn (plus Not sure, plus Skip where allowed): see liveAdapters.
 */
export function QuestionBlock({ lq, selectedId = null, changeable = false, disabled = false, onChoose, onChooseMany, selectedIds = [], extra, stream, reduceMotion }: Props) {
  const t = useT();
  const { colors } = useTheme();
  const host = useContext(SceneHostContext);
  const phoneReduce = useReduceMotion();
  const reduce = reduceMotion ?? phoneReduce;
  const q = enforceChatRules(lq.chat); // red-flag: no Skip, whatever the object says
  const lock = useResettableLock();
  // a screen that stays on the same question after an answer (the hard-stop "Not sure" explanation) disables the chips while it saves, then enables them
  // again: that arms the next tap (no message box around)
  useEffect(() => {
    if (!disabled) lock.reset();
  }, [disabled, lock]);
  const draft = useScene((s) => s.draft);
  const setDraft = useScene((s) => s.setDraft);
  // a changeable question that is answered shows as the patient's bubble; Change opens the chips again for as long as that answer stands
  const [reopenedAt, setReopenedAt] = useState<string | null | undefined>(undefined);
  const showChips = !changeable || selectedId === null || reopenedAt === selectedId;
  // A question that arrives (it is not already answered) first shows three dots in its own bubble; then the question streams in THERE; the options
  // fade in last. Red-flag questions get the dots, then appear whole (no streaming). Reduce motion: none of it, the question is simply there.
  const [intro] = useState(() => (stream ?? true) && showChips && !reduce);
  const [streams] = useState(() => intro && (lq.chat.type !== 'red_flag' || STREAM_RED_FLAG));
  const [phase, setPhase] = useState<'dots' | 'text' | 'ready'>(intro ? 'dots' : 'ready');
  // One timer per phase, each depending only on the phase: a re-render of the screen (the safety guard re-checks after every answer) can no
  // longer cancel a timer half way and leave the options hidden.
  const words = lq.chat.text.split(/\s+/).filter(Boolean).length;
  useEffect(() => {
    if (phase === 'dots') {
      const id = setTimeout(() => setPhase(streams ? 'text' : 'ready'), TYPING_UI_MS);
      return () => clearTimeout(id);
    }
    if (phase === 'text') {
      const id = setTimeout(() => setPhase('ready'), streamDuration(words) + 250);
      return () => clearTimeout(id);
    }
  }, [phase, streams, words]);
  // the orb in the message box works while the dots show
  useEffect(() => {
    if (intro) useScene.getState().setProcessing(phase === 'dots');
  }, [intro, phase]);
  useEffect(
    () => () => {
      if (intro) useScene.getState().setProcessing(false);
    },
    [intro],
  );

  useEffect(() => chatLog('question', lq.chat.id, lq.chat.type, 'phase =', phase), [phase, lq.chat.id, lq.chat.type]);
  const showSkip = q.allow_skip && q.type !== 'red_flag';
  const mine = draft && draft.questionId === q.id ? draft : null;
  const multi = q.input === 'multi';
  const current = host ? (mine?.id ?? selectedId) : selectedId;
  // several answers: the picks are kept in the draft as 'a+b' (no clinical meaning, only the ids the screen gave)
  const pickedIds = mine && mine.source === 'chip' ? mine.id.split('+') : mine ? [] : selectedIds;
  const isOn = (id: string) => (multi ? pickedIds.includes(id) : current === id);
  const labelOf = (id: string | null) => (id === NOT_SURE_ID ? t('answer.notSure') : id === SKIP_ID ? t('movement.skip') : (q.options.find((o) => o.id === id)?.label ?? ''));

  const pickMany = (id: string) => {
    if (disabled) return;
    setPhase('ready'); // a tap ends the intro at once
    if (!host) {
      if (lock.take()) (onChooseMany ?? ((ids: string[]) => onChoose(ids[0], 'chip')))([id]); // no message box around: answer at once
      return;
    }
    // "No pain" stands alone; any other feeling takes it out
    const base = pickedIds.filter((x) => (id === 'noPain' ? false : x !== 'noPain'));
    const ids = base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
    if (ids.length === 0) return setDraft(null);
    const label = ids.map((x) => q.options.find((o) => o.id === x)?.label ?? x).join(', ');
    setDraft({ questionId: q.id, id: ids.join('+'), optionId: ids.join('+'), source: 'chip', label, commit: () => (onChooseMany ? onChooseMany(ids) : onChoose(ids[0], 'chip')) });
  };

  const pick = (id: string, optionId: string | null, source: ChooseSource) => {
    if (disabled) return;
    setPhase('ready'); // a tap ends the intro at once (the explanation after Not sure must not wait for the dots)
    if (!host) {
      if (lock.take()) onChoose(optionId, source); // no message box around: answer at once, as before
      return;
    }
    // inside the sheet: the answer goes into the message box; tapping the same chip again takes it out
    if (mine?.id === id) setDraft(null);
    else setDraft({ questionId: q.id, id, optionId, source, label: labelOf(id), commit: () => onChoose(optionId, source) });
  };

  return (
    <View style={styles.block}>
      {/* the whole text is the bubble's label from the start, so a screen reader never waits for the dots or the streaming */}
      <BotBubble label={q.text}>
        {phase === 'dots' ? (
          <>
            <DotsRow reduceMotion={reduce} />
            <View testID="streaming-text" accessibilityLabel={q.text} style={styles.marker} />
          </>
        ) : (
          <>
            <StreamingText text={q.text} stream={streams} style={[font.body, { color: colors.text }]} />
            {extra}
          </>
        )}
      </BotBubble>
      {showChips ? (
        <View style={phase === 'ready' ? undefined : styles.waiting} pointerEvents={phase === 'ready' ? 'auto' : 'none'}>
        {/* compact pills that wrap onto more lines (RTL-safe: the row follows the layout direction), so every option and Not sure stay in view */}
        <View testID="answer-chips" style={styles.chips} accessibilityLabel={q.text}>
          {/* the quick replies arrive one after another (50 ms apart) once the question is in; remounted when ready so the stagger is seen */}
          {q.options.map((o, i) => (
            <Animated.View key={`${o.id}-${phase === 'ready' ? 'r' : 'w'}`} entering={phase === 'ready' ? enterDown(reduce, i) : undefined}>
              <Chip pill emphasis="primary" label={o.label} selected={isOn(o.id)} disabled={disabled} onPress={() => (multi ? pickMany(o.id) : pick(o.id, o.id, 'chip'))} />
            </Animated.View>
          ))}
          {/* Not sure is always there (a full-size pill, never hidden) */}
          {q.allow_not_sure === false ? null : (
            <Animated.View key={`ns-${phase === 'ready' ? 'r' : 'w'}`} entering={phase === 'ready' ? enterDown(reduce, q.options.length) : undefined}>
              <Chip pill emphasis="quiet" icon="help-circle-outline" label={t('answer.notSure')} selected={current === NOT_SURE_ID} disabled={disabled} onPress={() => pick(NOT_SURE_ID, null, 'not_sure')} />
            </Animated.View>
          )}
          {showSkip ? <Chip pill emphasis="quiet" label={t('movement.skip')} selected={current === SKIP_ID} disabled={disabled} onPress={() => pick(SKIP_ID, null, 'skip')} /> : null}
        </View>
        </View>
      ) : (
        <View style={styles.answered}>
          <UserBubble text={labelOf(selectedId)} avatar />
          <Chip compact emphasis="quiet" label={t('chat.change')} onPress={() => {
              lock.reset(); // the answer can be given again
              setReopenedAt(selectedId);
            }} style={styles.change} />
        </View>
      )}
      {/* a visible reminder, in words, of the next step: the chip is only a draft until Send */}
      {host && showChips && mine ? <Text style={[font.caption, { color: colors.muted }]}>{t('chat.pressSend')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 10 },
  // a wrapping row of pills, 8 apart; a little room so the pill borders are not clipped
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 2, paddingVertical: 2, alignItems: 'center' },
  answered: { gap: 6 },
  // plain (not animated) so it can never get stuck invisible: the row is hidden only while the question is still appearing
  waiting: { opacity: 0 },
  marker: { width: 0, maxHeight: 0 },
  change: { alignSelf: 'flex-end' },
});
