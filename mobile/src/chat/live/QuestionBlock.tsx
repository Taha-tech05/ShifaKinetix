import { useContext, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../store/settings';
import { BotBubble, UserBubble } from '../../ui/chat';
import { Chip } from '../../ui/Chip';
import { SceneHostContext, useScene } from '../../ui/scene';
import { useTheme } from '../../ui/ThemeProvider';
import { font } from '../../ui/theme';
import { enforceChatRules } from '../adapters';
import type { LiveQuestion } from '../liveAdapters';
import { STREAM_RED_FLAG } from '../config';
import { useResettableLock } from '../useOnceLock';
import { useReduceMotion } from '../useReduceMotion';
import { StreamingText } from './StreamingText';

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
  /** Stream the question in word by word. Default: yes, except for red-flag questions and with reduce motion. */
  stream?: boolean;
  reduceMotion?: boolean;
}

/**
 * One question in the chat, like the reference: the assistant's message (streams in), then one horizontal row of answer chips under it.
 * Tapping a chip puts that answer into the message box (it is not saved yet); Send saves it. Not sure and Skip are quieter chips at the
 * end of the same row. Only the options the question really has are drawn (plus Not sure, plus Skip where allowed): see liveAdapters.
 */
export function QuestionBlock({ lq, selectedId = null, changeable = false, disabled = false, onChoose, stream, reduceMotion }: Props) {
  const t = useT();
  const { colors } = useTheme();
  const host = useContext(SceneHostContext);
  const phoneReduce = useReduceMotion();
  const reduce = reduceMotion ?? phoneReduce;
  const q = enforceChatRules(lq.chat); // red-flag: no Skip, whatever the object says
  const lock = useResettableLock();
  const draft = useScene((s) => s.draft);
  const setDraft = useScene((s) => s.setDraft);
  // a changeable question that is answered shows as the patient's bubble; Change opens the chips again for as long as that answer stands
  const [reopenedAt, setReopenedAt] = useState<string | null | undefined>(undefined);
  const showChips = !changeable || selectedId === null || reopenedAt === selectedId;
  // the question streams in once, when it first appears open: not for red-flag questions (they appear at once) and not with reduce motion
  const [streamOnce] = useState(() => (stream ?? true) && showChips && !reduce && (lq.chat.type !== 'red_flag' || STREAM_RED_FLAG));

  const showSkip = q.allow_skip && q.type !== 'red_flag';
  const mine = draft && draft.questionId === q.id ? draft : null;
  const current = host ? (mine?.id ?? selectedId) : selectedId;
  const labelOf = (id: string | null) => (id === NOT_SURE_ID ? t('answer.notSure') : id === SKIP_ID ? t('movement.skip') : (q.options.find((o) => o.id === id)?.label ?? ''));

  const pick = (id: string, optionId: string | null, source: ChooseSource) => {
    if (disabled) return;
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
      <BotBubble>
        <StreamingText text={q.text} stream={streamOnce} style={[font.body, { color: colors.text }]} />
      </BotBubble>
      {showChips ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips} accessibilityLabel={q.text}>
          {q.options.map((o) => (
            <Chip key={o.id} compact emphasis="primary" label={o.label} selected={current === o.id} disabled={disabled} onPress={() => pick(o.id, o.id, 'chip')} />
          ))}
          {q.allow_not_sure === false ? null : <Chip compact emphasis="quiet" label={t('answer.notSure')} selected={current === NOT_SURE_ID} disabled={disabled} onPress={() => pick(NOT_SURE_ID, null, 'not_sure')} />}
          {showSkip ? <Chip compact emphasis="quiet" label={t('movement.skip')} selected={current === SKIP_ID} disabled={disabled} onPress={() => pick(SKIP_ID, null, 'skip')} /> : null}
        </ScrollView>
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
  // a little room at both ends so the first and last chip are not glued to the edge, and a half-visible chip shows the row scrolls
  chips: { gap: 8, paddingHorizontal: 2, paddingVertical: 2, alignItems: 'center' },
  answered: { gap: 6 },
  change: { alignSelf: 'flex-end' },
});
