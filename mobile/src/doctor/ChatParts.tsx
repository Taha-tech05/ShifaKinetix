// Pieces of the doctor's chat: the message list (doctor on the right, patient and AI on the left, time under each bubble, a separator per
// day) and the message box (text and a round send button: text only, no attachments). They only draw what they are given.
import { Ionicons } from '@expo/vector-icons';
import { useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { AppText } from '../components/AppText';
import { AnnotationCard } from '../chat/AnnotationCard';
import type { Annotation } from '../chat/annotation';
import { useT } from '../store/settings';
import { MIN_TAP } from '../theme';
import { useTheme } from '../ui/ThemeProvider';
import { BotBadge, UserAvatar } from '../ui/chat';
import { clock, dayKey } from './time';

export interface ChatItem {
  id: string; side: 'doctor' | 'other'; author: string; text: string; at: string; note?: string;
  /** A doctor's 3D annotation sent with this message: drawn as an annotation card whose note is the message text. */
  annotation?: Annotation | null;
  /** Who wrote an 'other' message: the AI assistant (sparkle badge) or the patient (person badge). The AI one carries a note. */
}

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

/**
 * The messages, with an optional `header` drawn at the top of the stream (the clinical cards) and an optional `footer` under the last
 * message (an unsent reply). The list follows the newest message only when a message is added, so opening a card does not jump.
 */
export function MessageList({ items, header, footer }: { items: ChatItem[]; header?: React.ReactNode; footer?: React.ReactNode }) {
  const { colors } = useTheme();
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const seen = useRef(-1);
  const rows = withDays(items);
  // Where the reader is: a new message follows only when they are at the bottom (or it is the first time the list is shown). A reader who
  // has scrolled up to older messages stays exactly where they are.
  const atBottom = useRef(true);
  const follow = () => {
    if (seen.current === items.length) return;
    const first = seen.current === -1;
    seen.current = items.length;
    if (first || atBottom.current) ref.current?.scrollToEnd({ animated: false });
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    atBottom.current = contentOffset.y + layoutMeasurement.height >= contentSize.height - 80;
  };
  return (
    <ScrollView ref={ref} style={styles.list} contentContainerStyle={styles.listBody} keyboardShouldPersistTaps="handled"
      onScroll={onScroll} scrollEventThrottle={100}
      onContentSizeChange={follow} accessibilityLabel="messages">
      {header}
      {rows.map((r) => r.kind === 'day' ? (
        <View key={`d${r.key}`} style={styles.day}>
          <View style={[styles.dayChip, { backgroundColor: colors.accentTint }]}>
            <AppText variant="secondary" color={colors.accentText}>{new Date(r.at).toLocaleDateString()}</AppText>
          </View>
        </View>
      ) : (
        <View key={r.item.id} style={[styles.row, r.item.side === 'doctor' && styles.rowMine]}>
          {r.item.annotation ? (
            <View style={styles.annotated}>
              <AppText variant="secondary" color={colors.muted} style={styles.author}>{r.item.author}</AppText>
              <AnnotationCard annotation={r.item.annotation} note={r.item.text} mine={r.item.side === 'doctor'} testID={`annotation-${r.item.id}`} />
            </View>
          ) : <View style={[styles.line, r.item.side === 'doctor' && styles.lineMine]}>
            {r.item.side === 'other' ? (r.item.note ? <BotBadge /> : <UserAvatar />) : null}
            <View accessible accessibilityLabel={[`${r.item.author}: ${r.item.text}`, r.item.note].filter(Boolean).join('. ')}
              style={[styles.bubble, r.item.side === 'doctor'
                ? [styles.mine, { backgroundColor: colors.userBubble, borderColor: colors.userBubble }]
                : [styles.theirs, { backgroundColor: colors.botBubble, borderColor: colors.botBubbleBorder }]]}>
              <AppText variant="secondary" color={r.item.side === 'doctor' ? colors.onUserBubble : colors.muted} style={styles.author}>{r.item.author}</AppText>
              <AppText color={r.item.side === 'doctor' ? colors.onUserBubble : colors.text}>{r.item.text}</AppText>
              {r.item.note ? <AppText variant="secondary" color={r.item.side === 'doctor' ? colors.onUserBubble : colors.muted}>{r.item.note}</AppText> : null}
            </View>
            {r.item.side === 'doctor' ? <BotBadge actor="doctor" /> : null}
          </View>}
          <AppText variant="secondary" color={colors.muted} style={styles.time}>{clock(r.item.at)}</AppText>
        </View>
      ))}
      {footer}
    </ScrollView>
  );
}

/**
 * A reply that did not reach the server: the doctor's own words on the right with "Not sent. Tap to retry", or "Sending…" while the
 * retry runs. Tapping sends the same words through the screen's own send function; nothing is sent by itself.
 */
export function UnsentBubble({ text, sending, onRetry }: { text: string; sending: boolean; onRetry: () => void }) {
  const { colors } = useTheme();
  const t = useT();
  const status = sending ? t('ux.sending') : t('ux.tapToRetry');
  return (
    <View style={[styles.row, styles.rowMine]}>
      <Pressable testID="unsent-reply" accessibilityRole="button" accessibilityLabel={`${text}. ${status}`} accessibilityState={{ disabled: sending, busy: sending }}
        disabled={sending} onPress={onRetry}
        style={[styles.bubble, styles.mine, { backgroundColor: colors.cautionTint, borderColor: colors.cautionBorder }]}>
        <AppText color={colors.text}>{text}</AppText>
        <View style={styles.status}>
          <Ionicons name={sending ? 'time-outline' : 'refresh-outline'} size={14} color={colors.cautionBase} />
          <AppText variant="secondary" color={colors.caution} style={styles.author}>{status}</AppText>
        </View>
      </Pressable>
    </View>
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
  placeholder?: string;
}

/** Text box with a round send button (off when empty or off). Text only: no image, voice or other attachments. */
export function Composer({ value, onChange, onSend, busy = false, offReason = null, sendLabel, inputLabel, placeholder }: ComposerProps) {
  const { colors } = useTheme();
  const off = !!offReason;
  const canSend = !busy && !off && value.trim().length > 0;
  return (
    <View style={[styles.composer, { borderTopColor: colors.line }]}>
      {offReason ? <AppText variant="secondary" color={colors.muted}>{offReason}</AppText> : null}
      <View style={styles.inputRow}>
        <TextInput value={value} onChangeText={onChange} multiline maxLength={2000} editable={!busy && !off} accessibilityLabel={inputLabel}
          placeholder={placeholder ?? inputLabel} placeholderTextColor={colors.muted}
          style={[styles.input, { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface }]} />
        <Pressable accessibilityRole="button" accessibilityLabel={sendLabel} accessibilityState={{ disabled: !canSend }} disabled={!canSend} onPress={onSend}
          style={({ pressed }) => [styles.send, { backgroundColor: canSend ? colors.accentFill : colors.disabled }, pressed && canSend && styles.pressed]}>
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
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, maxWidth: '100%' },
  lineMine: { justifyContent: 'flex-end' },
  bubble: { flexShrink: 1, maxWidth: '86%', borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  mine: { borderBottomEndRadius: 6 },
  annotated: { maxWidth: '86%', gap: 4 },
  theirs: { borderBottomStartRadius: 6 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pressed: { transform: [{ scale: 0.97 }] },
  author: { fontWeight: '700' },
  time: { fontSize: 11, lineHeight: 14, paddingHorizontal: 6 },
  composer: { gap: 6, paddingTop: 8, borderTopWidth: 1 },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  input: { flex: 1, minHeight: MIN_TAP, maxHeight: 120, borderWidth: 1, borderRadius: 26, paddingHorizontal: 16, paddingVertical: 10, fontSize: 16, textAlignVertical: 'top' },
  send: { width: MIN_TAP, height: MIN_TAP, borderRadius: MIN_TAP / 2, alignItems: 'center', justifyContent: 'center' },
});
