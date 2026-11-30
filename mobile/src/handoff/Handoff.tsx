// After the report, the bot asks in the same thread: the AI chat or a doctor? Each choice is added below as the patient's
// message and the chat it opens; nothing above is removed. Only drawn behind SafeGuard: a stopped assessment never gets here.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { ASSISTANT_ENABLED } from '../config';
import { useT } from '../store/settings';
import { BotBubble, ChipRow, UserBubble } from '../ui/chat';
import { Chip } from '../ui/Chip';
import { AiPanel } from './AiPanel';
import { DoctorPanel } from './DoctorPanel';
import { useThread } from './thread';
import type { HandoffChoice } from './thread';

export type { HandoffChoice } from './thread';

interface Props {
  /** A choice already made by the way the screen was opened. */
  initial?: HandoffChoice;
  /** The questions could not settle it: the doctor is offered first and stands out. */
  doctorFirst?: boolean;
  /** Other words for the doctor choice (a "not a muscle problem" result names a physio). */
  doctorLabel?: string;
}

export function Handoff({ initial, doctorFirst = false, doctorLabel }: Props) {
  const t = useT();
  const stored = useThread((s) => s.picked);
  const pick = useThread((s) => s.pick);
  const preselected = initial && (initial !== 'ai' || ASSISTANT_ENABLED) ? initial : null;
  useEffect(() => { if (preselected) pick(preselected); }, [preselected, pick]);
  const picked = stored.filter((c) => c !== 'ai' || ASSISTANT_ENABLED);
  const labels: Record<HandoffChoice, string> = { ai: t('handoff.ai'), doctor: doctorLabel ?? t('result.talkDoctor') };
  const offered = (doctorFirst ? ['doctor', 'ai'] as const : ['ai', 'doctor'] as const)
    .filter((c) => (c !== 'ai' || ASSISTANT_ENABLED) && !picked.includes(c));

  return (
    <View style={styles.stack}>
      <BotBubble>{t('handoff.question')}</BotBubble>
      {picked.map((choice) => (
        <View key={choice} style={styles.stack}>
          <UserBubble text={labels[choice]} />
          {choice === 'ai' ? <AiPanel /> : <DoctorPanel />}
        </View>
      ))}
      {offered.length > 0 ? (
        <ChipRow>
          {offered.map((choice) => (
            <Chip key={choice} large label={labels[choice]} selected={doctorFirst && choice === 'doctor'}
              onPress={() => pick(choice)} />
          ))}
          <Chip large emphasis="quiet" label={t('choice.book')} onPress={() => router.push('/book')} />
        </ChipRow>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 10 } });
