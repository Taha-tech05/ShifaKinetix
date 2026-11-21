import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useT } from '../../store/settings';
import { useTheme } from '../../ui/ThemeProvider';
import { MIN_TOUCH, font } from '../../ui/theme';
import { SEND_MORPH_MS, duration } from '../motion';
import { useResettableLock } from '../useOnceLock';
import { useReduceMotion } from '../useReduceMotion';
import { canSend } from '../WriteInChip';

interface Props {
  /** Called once per message with the text exactly as typed. */
  onSubmit: (rawText: string) => void;
  /** Compact state: one line, smaller. The field is still reachable. */
  compact?: boolean;
  disabled?: boolean;
  reduceMotion?: boolean;
}

/**
 * The persistent rounded composer at the bottom of the chat: "Write in your own words…". Send appears (small scale and fade) once there
 * is text. No attach icon. Whether it is shown at all is decided by composerRules, not here.
 */
export function LiveComposer({ onSubmit, compact = false, disabled = false, reduceMotion }: Props) {
  const { colors } = useTheme();
  const t = useT();
  const phoneReduce = useReduceMotion();
  const reduce = reduceMotion ?? phoneReduce;
  const [text, setText] = useState('');
  const lock = useResettableLock();
  const ready = canSend(text);

  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(ready ? 1 : 0, { duration: duration(SEND_MORPH_MS, reduce) });
  }, [ready, reduce, p]);
  const sendStyle = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scale: 0.8 + 0.2 * p.value }] }));

  const submit = () => {
    if (disabled || !ready || !lock.take()) return; // a double tap sends once
    onSubmit(text);
    setText('');
  };

  return (
    <View style={[styles.box, { backgroundColor: colors.sheetFallback, borderColor: colors.lineStrong, minHeight: compact ? 44 : MIN_TOUCH + 8 }]}>
      <TextInput
        value={text}
        onChangeText={(v) => {
          lock.reset(); // typing again arms the next message
          setText(v);
        }}
        editable={!disabled}
        multiline={!compact}
        blurOnSubmit={compact}
        returnKeyType={compact ? 'send' : 'default'}
        onSubmitEditing={compact ? submit : undefined}
        placeholder={`${t('chat.writeIn')}…`}
        placeholderTextColor={colors.muted}
        accessibilityLabel={t('chat.writeIn')}
        style={[font.body, styles.input, { color: colors.text }]}
      />
      {ready ? (
        <Animated.View style={sendStyle}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('chat.send')} disabled={disabled} onPress={submit} style={[styles.send, { backgroundColor: colors.accentFill }]}>
            <Ionicons name="send" size={18} color={colors.onAccent} />
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'flex-end', borderWidth: 1.5, borderRadius: 26, paddingStart: 16, paddingEnd: 4, paddingVertical: 4, gap: 6 },
  input: { flex: 1, maxHeight: 120, paddingVertical: 8 },
  send: { width: MIN_TOUCH - 4, height: MIN_TOUCH - 4, borderRadius: (MIN_TOUCH - 4) / 2, alignItems: 'center', justifyContent: 'center' },
});
