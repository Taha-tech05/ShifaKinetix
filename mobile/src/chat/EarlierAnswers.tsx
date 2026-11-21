import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../store/settings';
import { useTheme } from '../ui/ThemeProvider';
import { MIN_TOUCH, font } from '../ui/theme';
import { MessageBubble } from './MessageBubble';
import type { ChatMessage } from './types';

/** The "earlier answers" handle of the compact state: closed, only the question is visible; open, the history is listed under the handle. */
export function EarlierAnswers({ messages }: { messages: ChatMessage[] }) {
  const { colors } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  if (messages.length === 0) return null;
  const label = open ? t('chat.hideEarlier') : t('chat.earlierAnswers');
  // chevrons point along the reading direction in RTL
  const closedIcon = I18nManager.isRTL ? 'chevron-back' : 'chevron-forward';
  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={[styles.handle, { borderColor: colors.lineStrong }]}
      >
        <Ionicons name={open ? 'chevron-down' : closedIcon} size={16} color={colors.muted} />
        <Text style={[font.caption, styles.label, { color: colors.muted }]}>{`${label} (${messages.length})`}</Text>
      </Pressable>
      {open ? (
        <View style={styles.list}>
          {messages.map((m) => (
            <MessageBubble key={m.id} role={m.role} text={m.text} label={m.role === 'assistant' ? m.label : undefined} animate={false} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  handle: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: MIN_TOUCH, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  label: { fontWeight: '700' },
  list: { gap: 8 },
});
