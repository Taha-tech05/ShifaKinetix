import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useT } from '../store/settings';
import { BotBadge } from '../ui/chat';
import { useTheme } from '../ui/ThemeProvider';
import { font } from '../ui/theme';
import { useEnterStyle } from './useEnterStyle';
import { useReduceMotion } from './useReduceMotion';

interface Props {
  role: 'assistant' | 'user';
  text: string;
  /** Review status under an assistant message, e.g. "draft, awaiting clinician review". */
  label?: string;
  /** Slide up and fade in. Off for messages that are already part of the history. */
  animate?: boolean;
  /** Test/override; by default the phone's setting. */
  reduceMotion?: boolean;
}

/** One chat message. Assistant: left, crisp bubble with its circular badge. User: right, high-contrast reply bubble with a check (so it never relies on colour alone). */
export const MessageBubble = memo(function MessageBubble({ role, text, label, animate = true, reduceMotion }: Props) {
  const { colors } = useTheme();
  const t = useT();
  const phoneReduce = useReduceMotion();
  const enter = useEnterStyle(animate, reduceMotion ?? phoneReduce);
  const mine = role === 'user';
  return (
    <Animated.View style={[styles.row, mine ? styles.rowUser : styles.rowBot, enter]}>
      {mine ? null : <BotBadge />}
      <View
        accessible
        accessibilityRole="text"
        accessibilityLabel={`${mine ? t('chat.youSaid') : t('chat.assistantSaid')}: ${text}`}
        style={[
          styles.bubble,
          mine ? styles.bubbleUser : styles.bubbleBot,
          { backgroundColor: mine ? colors.userBubble : colors.botBubble, borderColor: mine ? colors.userBubble : colors.botBubbleBorder },
        ]}
      >
        {mine ? (
          <View style={styles.userLine}>
            <Ionicons name="checkmark-circle" size={18} color={colors.onUserBubble} />
            <Text style={[font.body, styles.userText, { color: colors.onUserBubble }]}>{text}</Text>
          </View>
        ) : (
          <>
            <Text style={[font.body, { color: colors.text }]}>{text}</Text>
            {label ? <Text style={[font.caption, styles.label, { color: colors.muted }]}>{label}</Text> : null}
          </>
        )}
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  rowBot: { justifyContent: 'flex-start' },
  rowUser: { justifyContent: 'flex-end' },
  bubble: { maxWidth: '88%', borderRadius: 20, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
  bubbleBot: { borderBottomStartRadius: 6, flexShrink: 1 },
  bubbleUser: { borderBottomEndRadius: 6 },
  userLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  userText: { fontWeight: '700', flexShrink: 1 },
  label: { fontSize: 12, lineHeight: 16 },
});
