// Pieces of the doctor's chat: the message list (doctor on the right, patient and AI on the left, time under each bubble, a separator per
// day) and the message box (text, round send button, small disabled image and voice icons). They only draw what they are given.
import { Ionicons } from '@expo/vector-icons';
import { useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../components/AppText';
import { useT } from '../store/settings';
import { MIN_TAP } from '../theme';
import { useTheme } from '../ui/ThemeProvider';
import { clock, dayKey } from './time';

export interface ChatItem { id: string; side: 'doctor' | 'other'; author: string; text: string; at: string; note?: string }

/** Items with a day separator before the first message of each day. Order is the server's; nothing is added, dropped or reordered. */
export function withDays(items: ChatItem[]): ({ kind: 'day'; key: string; at: string } | { kind: 'msg'; item: ChatItem })[] {
  const out: ({ kind: 'day'; key: string; at: string } | { kind: 'msg'; item: ChatItem })[] = [];
  let last = '';
  for (const item of items) {
    const day = dayKey(item.at);
    if (day && day !== last) { out.push({ kind: 'day', key: day, at: item.at }); last = day; }
    out.push({ kind: 'msg', item });
  }
  return out;
}

export function MessageList({ items }: { items: ChatItem[] }) {
  const { colors } = useTheme();
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const rows = withDays(items);
  return (
    <ScrollView ref={ref} style={styles.list} contentContainerStyle={styles.listBody} keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => ref.current?.scrollToEnd({ animated: false })} accessibilityLabel="messages">
      {rows.map((r) => r.kind === 'day' ? (
        <View key={`d${r.key}`} style={styles.day}>
          <View style={[styles.dayChip, { backgroundColor: colors.accentTint }]}>
            <AppText variant="secondary" color={colors.accentText}>{new Date(r.at).toLocaleDateString()}</AppText>
          </View>
        </View>
      ) : (
        <View key={r.item.id} style={[styles.row, r.item.side === 'doctor' && styles.rowMine]}>
          <View accessible accessibilityLabel={[`${r.item.author}: ${r.item.text}`, r.item.note].filter(Boolean).join('. ')}
            style={[styles.bubble, r.item.side === 'doctor'
              ? { backgroundColor: colors.accentFill, borderColor: colors.accentFill }
              : { backgroundColor: colors.bubble, borderColor: colors.lineStrong }]}>
            <AppText variant="secondary" color={r.item.side === 'doctor' ? colors.onAccent : colors.muted} style={styles.author}>{r.item.author}</AppText>
            <AppText color={r.item.side === 'doctor' ? colors.onAccent : colors.text}>{r.item.text}</AppText>
            {r.item.note ? <AppText variant="secondary" color={r.item.side === 'doctor' ? colors.onAccent : colors.muted}>{r.item.note}</AppText> : null}
          </View>
          <AppText variant="secondary" color={colors.muted} style={styles.time}>{clock(r.item.at)}</AppText>
        </View>
      ))}
    </ScrollView>
  );
}

interface ComposerProps {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  busy?: boolean;
  /** Nothing can be written now: the sentence says why, and the box and Send are off. */
  offReason?: string | null;
  sendLabel: string;
  inputLabel: string;
}

/** Text box with a round send button (off when empty or off), and the image and voice options as small disabled icons: they do nothing. */
export function Composer({ value, onChange, onSend, busy = false, offReason = null, sendLabel, inputLabel }: ComposerProps) {
  const { colors } = useTheme();
  const t = useT();
  const off = !!offReason;
  const canSend = !busy && !off && value.trim().length > 0;
  const stub = (icon: keyof typeof Ionicons.glyphMap, label: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: true }} disabled onPress={() => undefined} style={styles.tiny}>
      <Ionicons name={icon} size={20} color={colors.disabledText} />
    </Pressable>
  );
  return (
    <View style={styles.composer}>
      {offReason ? <AppText variant="secondary" color={colors.muted}>{offReason}</AppText> : null}
      <View style={styles.inputRow}>
        {stub('image-outline', t('doctorThreads.attachImage'))}
        {stub('mic-outline', t('doctorThreads.attachVoice'))}
        <TextInput value={value} onChangeText={onChange} multiline maxLength={2000} editable={!busy && !off} accessibilityLabel={inputLabel}
          placeholder={inputLabel} placeholderTextColor={colors.muted}
          style={[styles.input, { color: colors.text, borderColor: colors.lineStrong, backgroundColor: colors.surface }]} />
        <Pressable accessibilityRole="button" accessibilityLabel={sendLabel} accessibilityState={{ disabled: !canSend }} disabled={!canSend} onPress={onSend}
          style={[styles.send, { backgroundColor: canSend ? colors.accentFill : colors.disabled }]}>
          <Ionicons name="send" size={20} color={canSend ? colors.onAccent : colors.disabledText} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  listBody: { gap: 8, paddingVertical: 8 },
  day: { alignItems: 'center', paddingVertical: 4 },
  dayChip: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 2 },
  row: { alignItems: 'flex-start', gap: 2 },
  rowMine: { alignItems: 'flex-end' },
  bubble: { maxWidth: '86%', borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  author: { fontWeight: '700' },
  time: { fontSize: 11, lineHeight: 14, paddingHorizontal: 6 },
  composer: { gap: 6, paddingTop: 6 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  input: { flex: 1, minHeight: MIN_TAP, maxHeight: 120, borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, textAlignVertical: 'top' },
  send: { width: MIN_TAP, height: MIN_TAP, borderRadius: MIN_TAP / 2, alignItems: 'center', justifyContent: 'center' },
  tiny: { width: 32, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' },
});
