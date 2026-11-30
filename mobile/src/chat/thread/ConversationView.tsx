// The one look of a conversation, used by the AI chat, the patient's thread with the doctor and the doctor's view of it. It only
// draws what it is given: it adds, rewrites, reorders and drops nothing.
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../components/AppText';
import { useTheme } from '../../ui/ThemeProvider';

export interface ConversationItem {
  id: string;
  /** True for the person reading: their messages sit at the end side in the accent bubble. */
  mine: boolean;
  /** Who wrote it, in words, so the two sides are never told apart by colour or side alone. */
  author: string;
  text: string;
  /** A line under the text, such as the AI label. */
  note?: string;
  /** When it was written, if the screen shows it. */
  at?: string;
}

export function ConversationView({ items }: { items: ConversationItem[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.list}>
      {items.map((m) => {
        const text = m.mine ? colors.onAccent : colors.text;
        const quiet = m.mine ? colors.onAccent : colors.muted;
        return (
          <View key={m.id} style={[styles.row, m.mine && styles.rowMine]}>
            <View accessible accessibilityLabel={[`${m.author}: ${m.text}`, m.note].filter(Boolean).join('. ')}
              style={[styles.bubble, { backgroundColor: m.mine ? colors.accentFill : colors.bubble,
                borderColor: m.mine ? colors.accentFill : colors.lineStrong }]}>
              <AppText variant="secondary" color={quiet} style={styles.author}>{m.at ? `${m.author} · ${m.at}` : m.author}</AppText>
              <AppText variant="body" color={text}>{m.text}</AppText>
              {m.note ? <AppText variant="secondary" color={quiet}>{m.note}</AppText> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  row: { flexDirection: 'row', justifyContent: 'flex-start' },
  rowMine: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '88%', borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10, gap: 4 },
  author: { fontWeight: '700' },
});
