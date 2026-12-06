import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useT } from '../../store/settings';
import { useScene } from '../../ui/scene';
import type { ChatDraft } from '../../ui/scene';
import { HelperCallout } from '../../ui/feedback';
import { useTheme } from '../../ui/ThemeProvider';
import { MIN_TOUCH, font } from '../../ui/theme';
import { SEND_FLY_MS, SEND_FLY_RISE, SEND_MORPH_MS, duration } from '../motion';
import { sendHaptic } from '../../ui/motion';
import { useResettableLock } from '../useOnceLock';
import { chatLog } from '../devLog';
import { useReduceMotion } from '../useReduceMotion';
import { canSend } from '../WriteInChip';
import { AiOrb } from './AiOrb';

interface Props {
  /** The answer the patient picked from the chips: it shows in the box and Send saves it. */
  draft: ChatDraft | null;
  /** Typing is allowed by the demo setting and current region/language safety checks. Otherwise the box only shows the picked answer. */
  canType: boolean;
  /** Send the picked answer (saves it, exactly as the old screen did). */
  onSendDraft: () => void;
  /** Send typed text through the phrase check and matcher; an unconfirmed proposal never becomes an answer. */
  onSendText: (rawText: string) => void;
  /** The assistant is working on the last answer: the orb animates. */
  processing?: boolean;
  /** Compact state: one line, smaller. */
  compact?: boolean;
  /** Something in front of the box, in the same row (the "See the body" button). */
  leading?: React.ReactNode;
  reduceMotion?: boolean;
  /** Other words for the box (the AI chat calls it a message box). Default: the write-in or choose-an-answer wording. */
  inputLabel?: string;
  placeholder?: string;
}

/**
 * The message box at the bottom of the chat. It is where an answer is composed: tap a chip and the answer appears here; press Send to send
 * it. Where typing is allowed the placeholder invites "Write in your own words…"; where it is not, it points at the chips. No attach icon.
 * At its end sits the assistant's orb, which animates while the assistant is working; once there is something to send it turns into Send.
 */
export function LiveComposer({ draft, canType, onSendDraft, onSendText, processing = false, compact = false, leading, reduceMotion, inputLabel, placeholder: hintText }: Props) {
  const { colors } = useTheme();
  const t = useT();
  const phoneReduce = useReduceMotion();
  const reduce = reduceMotion ?? phoneReduce;
  const [text, setText] = useState('');
  const lock = useResettableLock();
  const ready = !!draft || (canType && canSend(text));
  // pressing the orb (where Send appears) before an answer is picked shows a gentle amber hint instead of doing nothing
  const [hint, setHint] = useState(false);

  // a new pick or new typing arms the next send (a stale second tap on the same one does nothing)
  const draftId = draft?.id ?? null;
  useEffect(() => {
    if (draftId !== null || text !== '') lock.reset(); // (clearing the box after a send must not re-arm it)
  }, [draftId, text, lock]);

  // orb <-> Send: opacity and a small scale only
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(ready ? 1 : 0, { duration: duration(SEND_MORPH_MS, reduce) });
  }, [ready, reduce, p]);
  const orbStyle = useAnimatedStyle(() => ({ opacity: 1 - p.value, transform: [{ scale: 1 - 0.2 * p.value }] }));
  const sendStyle = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scale: 0.8 + 0.2 * p.value }] }));

  // the sent answer lifts out of the box and settles into the chat above it (a ghost copy: the real bubble appears in the list as usual)
  const [flying, setFlying] = useState<string | null>(null);
  const fly = useSharedValue(0);
  const flyStyle = useAnimatedStyle(() => ({
    opacity: 1 - 0.85 * fly.value,
    transform: [{ translateY: -SEND_FLY_RISE * fly.value }, { scale: 1 - 0.06 * fly.value }],
  }));
  const startFly = (label: string) => {
    if (reduce || !label.trim()) return;
    setFlying(label);
    fly.value = 0;
    fly.value = withTiming(1, { duration: SEND_FLY_MS, easing: Easing.out(Easing.cubic) }, (done) => {
      if (done) runOnJS(setFlying)(null);
    });
  };

  const submit = () => {
    if (processing || !ready) return chatLog('send ignored:', processing ? 'the assistant is still working (processing)' : 'nothing to send');
    if (!lock.take()) return chatLog('send ignored: already sent (double tap)');
    void sendHaptic();
    setHint(false);
    if (draft) {
      startFly(draft.label);
      onSendDraft();
    } else {
      startFly(text);
      onSendText(text);
      setText('');
    }
  };

  const value = draft ? draft.label : text;
  const placeholder = hintText ?? (canType ? `${t('chat.writeIn')}…` : `${t('chat.chooseAnswer')}…`);
  return (
    <View style={styles.column}>
    {hint && !ready && !processing ? <HelperCallout text={t('ux.pickOption')} testID="composer-hint" /> : null}
    <View style={[styles.row, { minHeight: compact ? 44 : MIN_TOUCH + 8 }]}>
      {flying ? (
        <Animated.View pointerEvents="none" style={[styles.ghost, { backgroundColor: colors.userBubble }, flyStyle]}>
          <Text numberOfLines={2} style={[font.body, { color: colors.onUserBubble }]}>
            {flying}
          </Text>
        </Animated.View>
      ) : null}
      {leading}
      <View style={[styles.box, { backgroundColor: colors.sheetSurface, borderColor: colors.lineStrong }]}>
        <TextInput
          value={value}
          onChangeText={(v) => {
            if (!canType) return;
            if (draft) useScene.getState().setDraft(null); // typing over a picked answer takes the pick out of the box
            setText(v);
          }}
          editable={canType && !processing}
          multiline={canType && !compact}
          blurOnSubmit={compact}
          returnKeyType={compact ? 'send' : 'default'}
          onSubmitEditing={compact ? submit : undefined}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          accessibilityLabel={inputLabel ?? (canType ? t('chat.writeIn') : t('chat.chooseAnswer'))}
          style={[font.body, styles.input, { color: colors.text }]}
        />
      </View>
      <View style={styles.action}>
        <Animated.View pointerEvents={ready || processing ? 'none' : 'box-none'} style={[styles.layer, orbStyle]}>
          {/* not a second Send button for a screen reader: the box's own label already says to choose an answer */}
          <Pressable accessible={false} onPress={() => setHint(true)} style={styles.layer}>
            <AiOrb processing={processing} size={40} reduceMotion={reduce} />
          </Pressable>
        </Animated.View>
        <Animated.View pointerEvents={ready ? 'auto' : 'none'} style={[styles.layer, sendStyle]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('chat.send')}
            accessibilityState={{ disabled: processing }}
            disabled={processing}
            onPress={submit}
            style={[styles.send, { backgroundColor: colors.accentFill }]}
          >
            <Ionicons name="send" size={18} color={colors.onAccent} />
          </Pressable>
        </Animated.View>
      </View>
    </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ghost: { position: 'absolute', end: MIN_TOUCH + 8, bottom: 0, maxWidth: '75%', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, zIndex: 5 },
  column: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  box: { flex: 1, borderWidth: 1, borderRadius: 26, paddingHorizontal: 16, paddingVertical: 2, justifyContent: 'center' },
  input: { maxHeight: 120, paddingVertical: 8 },
  action: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  layer: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  send: { width: MIN_TOUCH - 4, height: MIN_TOUCH - 4, borderRadius: (MIN_TOUCH - 4) / 2, alignItems: 'center', justifyContent: 'center' },
});
