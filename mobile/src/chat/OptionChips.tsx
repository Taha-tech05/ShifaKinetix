import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { enterDown } from '../ui/motion';
import { useT } from '../store/settings';
import { Chip } from '../ui/Chip';
import { enforceChatRules } from './adapters';
import { CHIP_FADE_MS, duration } from './motion';
import type { AnswerEvent, ChatQuestion } from './types';
import { useReduceMotion } from './useReduceMotion';
import { useOnceLock } from './useOnceLock';
import { WriteInChip } from './WriteInChip';

interface Props {
  question: ChatQuestion;
  onAnswer: (event: AnswerEvent) => void;
  /** Free text typed by the patient. The host matches it and shows a ConfirmMatchBubble; nothing is answered here. */
  onWriteIn?: (rawText: string) => void;
  /** The typing dots are showing: the chips are visible but cannot be tapped yet. */
  disabled?: boolean;
  /** Test override of the red-flag free-text flag. */
  freeTextOnRedFlag?: boolean;
  reduceMotion?: boolean;
}

const NOT_SURE = '__not_sure';
const SKIP = '__skip';

function FadeItem({ faded, reduce, children }: { faded: boolean; reduce: boolean; children: React.ReactNode }) {
  const v = useSharedValue(1);
  useEffect(() => {
    v.value = withTiming(faded ? 0 : 1, { duration: duration(CHIP_FADE_MS, reduce) });
  }, [faded, reduce, v]);
  const style = useAnimatedStyle(() => ({ opacity: v.value }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/**
 * The answer area: wrapping chips, then "Not sure" (= unknown), "Skip" (= unknown; narrowing and movement only, never red-flag)
 * and, last, "Write in your own words". The chosen chip stays while the others fade out, then the answer is sent exactly once.
 */
export function OptionChips({ question: raw, onAnswer, onWriteIn, disabled = false, freeTextOnRedFlag, reduceMotion }: Props) {
  const t = useT();
  const phoneReduce = useReduceMotion();
  const reduce = reduceMotion ?? phoneReduce;
  // the safety rules are applied here too, whatever the question object says
  const question = enforceChatRules(raw, freeTextOnRedFlag);
  const [chosen, setChosen] = useState<string | null>(null);
  const lock = useOnceLock();
  const choose = useCallback(
    (id: string, optionId: string | null, source: AnswerEvent['source']) => {
      if (disabled || !lock()) return; // a double tap answers once
      setChosen(id);
      onAnswer({ questionId: question.id, optionId, source, rawText: null }); // recorded at once; the fade below is only visual
    },
    [disabled, lock, onAnswer, question.id],
  );

  const showSkip = question.allow_skip && question.type !== 'red_flag';
  const items: { id: string; label: string; icon?: 'help-circle-outline' | 'play-skip-forward-outline'; run: () => void }[] = [
    ...question.options.map((o) => ({ id: o.id, label: o.label, run: () => choose(o.id, o.id, 'chip') })),
    ...(question.allow_not_sure === false ? [] : [{ id: NOT_SURE, label: t('chat.notSure'), icon: 'help-circle-outline' as const, run: () => choose(NOT_SURE, null, 'not_sure') }]),
    ...(showSkip ? [{ id: SKIP, label: t('chat.skip'), icon: 'play-skip-forward-outline' as const, run: () => choose(SKIP, null, 'skip') }] : []),
  ];

  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {items.map((it, i) => (
        // staggered entrance, 50 ms apart; the fade below is the separate "chosen" animation
        <Animated.View key={it.id} entering={enterDown(reduce, i)}>
          <FadeItem faded={chosen !== null && chosen !== it.id} reduce={reduce}>
            <Chip pill emphasis={it.icon ? 'quiet' : 'primary'} label={it.label} icon={it.icon} selected={chosen === it.id} disabled={disabled || (chosen !== null && chosen !== it.id)} onPress={it.run} />
          </FadeItem>
        </Animated.View>
      ))}
      {question.allow_free_text && onWriteIn ? (
        <FadeItem faded={chosen !== null} reduce={reduce}>
          <WriteInChip disabled={disabled || chosen !== null} reduceMotion={reduce} onSubmit={onWriteIn} />
        </FadeItem>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
});
