import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useT } from '../../store/settings';
import { BotBubble, ChipRow, UserBubble } from '../../ui/chat';
import { Chip } from '../../ui/Chip';
import { enforceChatRules } from '../adapters';
import type { LiveQuestion } from '../liveAdapters';
import { CHIP_FADE_MS, duration } from '../motion';
import { useDelay } from '../useDelay';
import { useResettableLock } from '../useOnceLock';
import { useReduceMotion } from '../useReduceMotion';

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
   * Called at once on the tap, before any animation. The route saves the answer exactly as the old screen did: the option id for a chip,
   * null for Not sure and Skip (both mean unknown).
   */
  onChoose: (optionId: string | null, source: ChooseSource) => void;
  reduceMotion?: boolean;
}

function FadeItem({ faded, reduce, children }: { faded: boolean; reduce: boolean; children: React.ReactNode }) {
  const v = useSharedValue(1);
  useEffect(() => {
    v.value = withTiming(faded ? 0 : 1, { duration: duration(CHIP_FADE_MS, reduce) });
  }, [faded, reduce, v]);
  const style = useAnimatedStyle(() => ({ opacity: v.value }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

type Phase = 'asking' | 'fading' | 'answered';

/**
 * One question in the chat: the assistant bubble (live avatar and label), then the options inline under it, left-aligned and wrapping,
 * with Not sure and Skip in a separate quieter row. The answer is recorded synchronously on the tap; then the other chips fade out and
 * the chosen answer shows as the patient's right-aligned bubble. Only the options the question really has are drawn (plus Not sure,
 * plus Skip where allowed): see liveAdapters.
 */
export function QuestionBlock({ lq, selectedId = null, changeable = false, disabled = false, onChoose, reduceMotion }: Props) {
  const t = useT();
  const phoneReduce = useReduceMotion();
  const reduce = reduceMotion ?? phoneReduce;
  const q = enforceChatRules(lq.chat); // red-flag: no Skip, whatever the object says
  const lock = useResettableLock();
  const later = useDelay();
  const [phase, setPhase] = useState<Phase>(changeable && selectedId !== null ? 'answered' : 'asking');
  const [chosen, setChosen] = useState<string | null>(null);

  const showSkip = q.allow_skip && q.type !== 'red_flag';
  const current = chosen ?? selectedId;
  const labelOf = (id: string | null) => (id === NOT_SURE_ID ? t('answer.notSure') : id === SKIP_ID ? t('movement.skip') : (q.options.find((o) => o.id === id)?.label ?? ''));

  const choose = (id: string, optionId: string | null, source: ChooseSource) => {
    if (disabled || !lock.take()) return; // a double tap answers once
    onChoose(optionId, source); // 1. record, synchronously
    setChosen(id); // 2. then the animation
    setPhase('fading');
    later(() => setPhase('answered'), duration(CHIP_FADE_MS, reduce));
  };
  const change = () => {
    lock.reset();
    setChosen(null);
    setPhase('asking');
  };

  return (
    <View style={styles.block}>
      <BotBubble>{q.text}</BotBubble>
      {phase === 'answered' ? (
        <View style={styles.answered}>
          <UserBubble text={labelOf(current)} />
          {changeable ? <Chip compact emphasis="quiet" label={t('chat.change')} onPress={change} style={styles.change} /> : null}
        </View>
      ) : (
        <>
          <ChipRow>
            {q.options.map((o) => (
              <FadeItem key={o.id} faded={phase === 'fading' && chosen !== o.id} reduce={reduce}>
                <Chip compact emphasis="primary" label={o.label} selected={current === o.id} disabled={disabled || phase === 'fading'} onPress={() => choose(o.id, o.id, 'chip')} />
              </FadeItem>
            ))}
          </ChipRow>
          <View testID="secondary-chips">
            <ChipRow>
              {q.allow_not_sure === false ? null : (
                <FadeItem faded={phase === 'fading' && chosen !== NOT_SURE_ID} reduce={reduce}>
                  <Chip compact emphasis="quiet" label={t('answer.notSure')} selected={current === NOT_SURE_ID} disabled={disabled || phase === 'fading'} onPress={() => choose(NOT_SURE_ID, null, 'not_sure')} />
                </FadeItem>
              )}
              {showSkip ? (
                <FadeItem faded={phase === 'fading' && chosen !== SKIP_ID} reduce={reduce}>
                  <Chip compact emphasis="quiet" label={t('movement.skip')} disabled={disabled || phase === 'fading'} onPress={() => choose(SKIP_ID, null, 'skip')} />
                </FadeItem>
              ) : null}
            </ChipRow>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 10 },
  answered: { gap: 6 },
  change: { alignSelf: 'flex-end' },
});
