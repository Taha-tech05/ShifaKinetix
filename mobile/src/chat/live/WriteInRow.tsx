import { router } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';
import { useT } from '../../store/settings';
import { BotBubble, UserBubble } from '../../ui/chat';
import { ConfirmMatchBubble } from '../ConfirmMatchBubble';
import { NOT_USED_NOTICES, changeEntry, confirmEntry, noneEntry } from './writeInFlow';
import type { WriteInEntry } from './writeInFlow';

/**
 * One write-in in the chat: what the patient typed, then "Did you mean this?" (a proposal, never an answer), or a plain sentence saying the
 * words were not used. The only way an answer comes out of this row is the patient's tap on the proposed option (confirmEntry).
 */
export function WriteInRow({ entry }: { entry: WriteInEntry }) {
  const t = useT();
  return (
    <View style={styles.col}>
      <UserBubble text={entry.text} />
      {entry.status === 'working' ? <BotBubble>{t('care.matchWorking')}</BotBubble> : null}
      {(entry.status === 'pending' || entry.status === 'escalation') && entry.match ? (
        <ConfirmMatchBubble
          question={entry.question}
          rawText={entry.text}
          match={entry.match}
          onConfirm={(optionId) => { void confirmEntry(entry.id, optionId); }}
          onChange={() => changeEntry(entry.id)}
          onNone={() => { void noneEntry(entry.id); }}
          onSos={() => { void Linking.openURL('tel:1122'); }}
          onTalkDoctor={() => router.push('/report/doctor')}
        />
      ) : null}
      {entry.status === 'done' && entry.notice ? (
        <BotBubble tone="caution">{NOT_USED_NOTICES.has(entry.notice) ? `${t(entry.notice)} ${t('care.matchNext')}` : t(entry.notice)}</BotBubble>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ col: { gap: 10 } });
