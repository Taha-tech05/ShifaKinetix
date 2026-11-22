import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useT } from '../store/settings';
import { Chip } from '../ui/Chip';
import { useTheme } from '../ui/ThemeProvider';
import { MIN_TOUCH, font } from '../ui/theme';
import { SEND_MORPH_MS, duration } from './motion';
import { useReduceMotion } from './useReduceMotion';

interface Props {
  /** Called once with the text exactly as typed. The host decides what it means (see ConfirmMatchBubble); the chat never turns text into a safety answer. */
  onSubmit: (rawText: string) => void;
  disabled?: boolean;
  /** An attach action. Without it the attach icon is only decoration. */
  onAttach?: () => void;
  reduceMotion?: boolean;
}

/** True when there is something to send: whitespace alone does not count. */
export const canSend = (text: string) => text.trim().length > 0;

/** The last chip, "Write in your own words". Tapping it opens an inline input; the attach icon turns into Send once there is text. */
export function WriteInChip({ onSubmit, disabled = false, onAttach, reduceMotion }: Props) {
  const { colors } = useTheme();
  const t = useT();
  const phoneReduce = useReduceMotion();
  const reduce = reduceMotion ?? phoneReduce;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const sent = useRef(false);
  const ready = canSend(text);

  // attach <-> send morph: opacity and a small scale only
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(ready ? 1 : 0, { duration: duration(SEND_MORPH_MS, reduce) });
  }, [ready, reduce, p]);
  const attachStyle = useAnimatedStyle(() => ({ opacity: 1 - p.value, transform: [{ scale: 1 - 0.2 * p.value }] }));
  const sendStyle = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scale: 0.8 + 0.2 * p.value }] }));

  if (!open) return <Chip large label={t('chat.writeIn')} icon="create-outline" disabled={disabled} onPress={() => setOpen(true)} />;

  const submit = () => {
    if (disabled || !ready || sent.current) return;
    sent.current = true; // a double tap sends once
    onSubmit(text);
  };

  return (
    <View style={[styles.composer, { backgroundColor: colors.sheetFallback, borderColor: colors.lineStrong }]}>
      <TextInput
        autoFocus
        multiline
        value={text}
        onChangeText={setText}
        editable={!disabled}
        placeholder={t('chat.writeInHint')}
        placeholderTextColor={colors.muted}
        accessibilityLabel={t('chat.writeIn')}
        style={[font.body, styles.input, { color: colors.text }]}
      />
      <View style={styles.action}>
        <Animated.View pointerEvents="none" style={[styles.icon, attachStyle]}>
          <Ionicons name="attach" size={22} color={colors.muted} />
        </Animated.View>
        {onAttach && !ready ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('chat.attach')} onPress={onAttach} style={styles.hit} />
        ) : null}
        <Animated.View pointerEvents={ready ? 'auto' : 'none'} style={[styles.icon, sendStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('chat.send')}
            accessibilityState={{ disabled: !ready || disabled }}
            disabled={!ready || disabled}
            onPress={submit}
            style={[styles.send, { backgroundColor: colors.accentFill }]}
          >
            <Ionicons name="send" size={18} color={colors.onAccent} />
          </Pressable>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  composer: { flexDirection: 'row', alignItems: 'flex-end', borderWidth: 1.5, borderRadius: 26, paddingStart: 16, paddingEnd: 4, paddingVertical: 4, alignSelf: 'stretch' },
  input: { flex: 1, minHeight: MIN_TOUCH - 8, maxHeight: 120, paddingVertical: 10 },
  action: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  icon: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  hit: { position: 'absolute', width: MIN_TOUCH, height: MIN_TOUCH },
  send: { width: MIN_TOUCH - 4, height: MIN_TOUCH - 4, borderRadius: (MIN_TOUCH - 4) / 2, alignItems: 'center', justifyContent: 'center' },
});
