import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../store/settings';
import { useTypingDelay } from '../ui/chat';
import { useTheme } from '../ui/ThemeProvider';
import { MIN_TOUCH, font, space } from '../ui/theme';
import { ConfirmMatchBubble } from './ConfirmMatchBubble';
import { EarlierAnswers } from './EarlierAnswers';
import { MessageBubble } from './MessageBubble';
import { MovementNote } from './MovementNote';
import { typingDelayMs } from './motion';
import { OptionChips } from './OptionChips';
import { TranscriptFade } from './TranscriptFade';
import { TypingIndicator } from './TypingIndicator';
import type { AnswerEvent, ChatMessage, ChatQuestion, MatchResult } from './types';
import { useReduceMotion } from './useReduceMotion';

/** Only the newest rows animate in (older rows are already settled), which keeps the frame rate steady next to the 3D scene. */
const ANIMATED_TAIL = 3;

export interface PendingMatch {
  rawText: string;
  result: MatchResult;
}

interface Props {
  /** Earlier messages (questions and answers), oldest first. The current question is NOT in here. */
  messages: ChatMessage[];
  /** The question being asked; null when there is none (for example a verdict is showing). */
  question: ChatQuestion | null;
  onAnswer: (event: AnswerEvent) => void;
  /** Free text typed by the patient. The host matches it and answers with `pendingMatch`. */
  onWriteIn?: (rawText: string) => void;
  /** Result of matching free text: shows the confirm bubble (or the escalation prompt on a red-flag hit) instead of the chips. */
  pendingMatch?: PendingMatch | null;
  onConfirmMatch?: (optionId: string) => void;
  onChangeMatch?: () => void;
  onNoneMatch?: () => void;
  onSos?: () => void;
  onTalkDoctor?: () => void;
  /** Compact state: only the current question, its options and the "earlier answers" handle. */
  compact?: boolean;
  /** Called by the "See the body" pill. The host collapses the sheet with its existing controls; the user can drag it back. */
  onSeeBody?: () => void;
  /** Verdict and escalation screens show at once, without the typing dots. */
  immediate?: boolean;
  /** Test override of the red-flag free-text flag. */
  freeTextOnRedFlag?: boolean;
  reduceMotion?: boolean;
}

type Row = { key: string; kind: 'message'; message: ChatMessage } | { key: string; kind: 'note' } | { key: string; kind: 'question'; question: ChatQuestion } | { key: string; kind: 'typing' };

/**
 * The chat: a transcript that fades out at its top over a translucent fill (the 3D body shows through), and a solid answer area
 * with the chips or the confirm bubble. Its height is whatever the host gives it; it adds no snap points of its own.
 */
export function ChatSheet({
  messages,
  question,
  onAnswer,
  onWriteIn,
  pendingMatch = null,
  onConfirmMatch,
  onChangeMatch,
  onNoneMatch,
  onSos,
  onTalkDoctor,
  compact = false,
  onSeeBody,
  immediate = false,
  freeTextOnRedFlag,
  reduceMotion,
}: Props) {
  const { colors } = useTheme();
  const t = useT();
  const phoneReduce = useReduceMotion();
  const reduce = reduceMotion ?? phoneReduce;
  // dots before a normal question: 300-600 ms. Escalation / verdict UI and reduce motion show at once.
  const typing = useTypingDelay(question?.id ?? '', immediate || reduce || !question, typingDelayMs(question?.text.length ?? 0)) && !!question;

  const rows: Row[] = [];
  for (const m of messages) rows.push({ key: m.id, kind: 'message', message: m });
  if (question) {
    if (typing) rows.push({ key: 'typing', kind: 'typing' });
    else {
      if (question.type === 'movement') rows.push({ key: `${question.id}:note`, kind: 'note' });
      rows.push({ key: `${question.id}:q`, kind: 'question', question });
    }
  }

  const list = useRef<FlatList<Row>>(null);
  const [follow, setFollow] = useState(true);
  useEffect(() => {
    if (follow && !compact) list.current?.scrollToEnd({ animated: !reduce });
  }, [rows.length, follow, compact, reduce]);

  const renderRow = useCallback(
    ({ item, index }: { item: Row; index: number }) => {
      const animate = index >= rows.length - ANIMATED_TAIL;
      if (item.kind === 'typing') return <TypingIndicator reduceMotion={reduce} />;
      if (item.kind === 'note') return <MovementNote />;
      if (item.kind === 'question') return <MessageBubble role="assistant" text={item.question.text} label={item.question.label} animate={animate} reduceMotion={reduce} />;
      const m = item.message;
      return <MessageBubble role={m.role} text={m.text} label={m.role === 'assistant' ? m.label : undefined} animate={animate} reduceMotion={reduce} />;
    },
    [reduce, rows.length],
  );

  const current = rows.filter((r) => r.kind !== 'message');
  const answerArea = pendingMatch && question ? (
    <ConfirmMatchBubble
      question={question}
      rawText={pendingMatch.rawText}
      match={pendingMatch.result}
      onConfirm={onConfirmMatch ?? noop}
      onChange={onChangeMatch ?? noop}
      onNone={onNoneMatch ?? noop}
      onSos={onSos}
      onTalkDoctor={onTalkDoctor}
    />
  ) : question ? (
    <OptionChips key={question.id} question={question} onAnswer={onAnswer} onWriteIn={onWriteIn} disabled={typing} freeTextOnRedFlag={freeTextOnRedFlag} reduceMotion={reduce} />
  ) : null;

  return (
    <View style={[styles.root, { backgroundColor: colors.sheet }]}>
      <View style={styles.transcript}>
        {compact ? (
          <View style={styles.compact}>
            <EarlierAnswers messages={messages} />
            {current.map((r) => (r.kind === 'typing' ? <TypingIndicator key={r.key} reduceMotion={reduce} /> : r.kind === 'note' ? <MovementNote key={r.key} /> : r.kind === 'question' ? <MessageBubble key={r.key} role="assistant" text={r.question.text} label={r.question.label} reduceMotion={reduce} /> : null))}
          </View>
        ) : (
          <FlatList
            ref={list}
            data={rows}
            keyExtractor={(r) => r.key}
            renderItem={renderRow}
            contentContainerStyle={styles.content}
            ItemSeparatorComponent={Gap}
            removeClippedSubviews
            windowSize={7}
            initialNumToRender={8}
            onScrollBeginDrag={() => setFollow(false)}
            onMomentumScrollEnd={(e) => {
              const n = e.nativeEvent;
              setFollow(n.contentOffset.y + n.layoutMeasurement.height >= n.contentSize.height - 24);
            }}
          />
        )}
        <TranscriptFade />
      </View>
      <View style={[styles.answers, { backgroundColor: colors.sheetFallback, borderTopColor: colors.line }]}>
        {question?.needs_body && onSeeBody ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('chat.seeBody')}
            onPress={onSeeBody}
            style={[styles.pill, { borderColor: colors.lineStrong, backgroundColor: colors.controlFill }]}
          >
            <Ionicons name="body-outline" size={18} color={colors.text} />
            <Text style={[font.caption, styles.pillText, { color: colors.text }]}>{t('chat.seeBody')}</Text>
          </Pressable>
        ) : null}
        {answerArea}
      </View>
    </View>
  );
}

const noop = () => undefined;
const Gap = () => <View style={{ height: space.sm }} />;

const styles = StyleSheet.create({
  root: { flex: 1 },
  transcript: { flex: 1, overflow: 'hidden' },
  content: { paddingHorizontal: 16, paddingTop: 28, paddingBottom: 8 },
  compact: { paddingHorizontal: 16, paddingTop: 8, gap: space.sm },
  answers: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, gap: space.sm, borderTopWidth: StyleSheet.hairlineWidth },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: MIN_TOUCH, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  pillText: { fontWeight: '700' },
});
