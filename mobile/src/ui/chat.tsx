import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useT } from '../store/settings';
import { Chip } from './Chip';
import { useTheme } from './ThemeProvider';
import { font } from './theme';

/** The small "ShifaKinetix" name above a bot message, so bot and patient are told apart by more than colour. */
export function BotLabel({ name = 'ShifaKinetix' }: { name?: string } = {}) {
  const { colors } = useTheme();
  return (
    <View style={styles.botLabel}>
      <Text style={[font.caption, { color: colors.muted, fontSize: 12, lineHeight: 16, fontWeight: '700' }]}>{name}</Text>
    </View>
  );
}

/**
 * The circular badge at the start of every assistant message (redesign): an AI spark for normal messages, a shield for safety notes,
 * an alert for the red-flag state. Decorative: the bubble's own label carries the meaning.
 */
export function BotBadge({ tone = 'normal', actor = 'ai' }: { tone?: 'normal' | 'alert' | 'caution' | 'ai'; actor?: 'ai' | 'doctor' }) {
  const { colors } = useTheme();
  const look = tone === 'alert' ? { bg: colors.danger, fg: colors.onAccent, icon: 'alert' as const }
    : tone === 'caution' ? { bg: colors.cautionTint, fg: colors.cautionBase, icon: 'shield-checkmark' as const }
    : tone === 'ai' ? { bg: colors.aiTint, fg: colors.ai, icon: 'sparkles' as const }
    : actor === 'doctor' ? { bg: colors.userBubble, fg: colors.onUserBubble, icon: 'medkit' as const }
    : { bg: colors.userBubble, fg: colors.onUserBubble, icon: 'sparkles' as const };
  return (
    <View style={[styles.badge, { backgroundColor: look.bg, borderColor: tone === 'caution' ? colors.cautionBorder : look.bg }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Ionicons name={look.icon} size={14} color={look.fg} />
    </View>
  );
}

/**
 * A message from the app: crisp solid bubble with a 1px border, the small ShifaKinetix name, and a circular badge at its start.
 * tone "caution" = safety or instruction note (warning tint with a warning icon), "ai" = AI-generated content (own tint and tag),
 * "alert" = red flag only (red).
 */
export function BotBubble({ children, tone = 'normal', label, actor = 'ai', name }: { children: React.ReactNode; tone?: 'normal' | 'alert' | 'caution' | 'ai'; label?: string; actor?: 'ai' | 'doctor'; name?: string }) {
  const { colors } = useTheme();
  const t = useT();
  const fill = tone === 'caution' ? colors.cautionTint : tone === 'ai' ? colors.aiTint : tone === 'alert' ? colors.dangerTint : colors.botBubble;
  const border = tone === 'alert' ? colors.danger : tone === 'caution' ? colors.cautionBorder : tone === 'ai' ? colors.ai : colors.botBubbleBorder;
  return (
    <View style={styles.botRow}>
      <BotBadge tone={tone} actor={actor} />
      <View style={[styles.bubble, styles.botBubble, { backgroundColor: fill, borderColor: border }]} accessible accessibilityLabel={label}>
        <BotLabel name={name} />
        {tone === 'caution' ? <Ionicons name="warning-outline" size={20} color={colors.cautionBase} /> : null}
        {typeof children === 'string' ? <Text style={[font.body, { color: colors.text }]}>{children}</Text> : children}
        {tone === 'ai' ? <Chip tone="ai" label={t('scene.aiTag')} icon="sparkles-outline" /> : null}
      </View>
    </View>
  );
}

/** The patient's answer: a compact right-aligned reply chip in the high-contrast user colour, with a small check so it reads as "you" without relying on colour. */
export function UserBubble({ text, avatar = false }: { text: string; avatar?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.userRow, avatar && styles.userRowAvatar]}>
      {/* the tick sits inline in the one Text: a row with a shrinking Text made Android cut the second word off ("After an") */}
      <View style={[styles.bubble, styles.userBubble, { backgroundColor: colors.userBubble, borderColor: colors.userBubble }]}>
        <Text style={[font.body, { color: colors.onUserBubble, fontWeight: '700' }]}>
          <Ionicons name="checkmark-circle" size={18} color={colors.onUserBubble} />
          {` ${text}`}
        </Text>
      </View>
      {avatar ? <UserAvatar /> : null}
    </View>
  );
}

/** The patient's avatar, at the end of their message: a plain person disc in theme colours. */
export function UserAvatar() {
  const { colors } = useTheme();
  return (
    <View style={[styles.userAvatar, { backgroundColor: colors.sheetSurface, borderColor: colors.lineStrong }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Ionicons name="person" size={16} color={colors.text} />
    </View>
  );
}

function Dot({ index, still }: { index: number; still: boolean }) {
  const { colors } = useTheme();
  const v = useSharedValue(0.35);
  useEffect(() => {
    if (still) return;
    v.value = withDelay(index * 160, withRepeat(withSequence(withTiming(1, { duration: 320 }), withTiming(0.35, { duration: 320 })), -1));
  }, [index, still, v]);
  const style = useAnimatedStyle(() => ({ opacity: still ? 0.7 : v.value }));
  return <Animated.View style={[styles.dot, { backgroundColor: colors.muted }, style]} />;
}

/** Three pulsing dots in a bot bubble, shown before each new message. Static when the phone asks for reduced motion. */
export function TypingDots({ label, still = false }: { label: string; still?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.botRow}>
      <BotBadge />
      <View style={[styles.bubble, styles.botBubble, styles.dots, { backgroundColor: colors.botBubble, borderColor: colors.botBubbleBorder }]} accessible accessibilityLabel={label} accessibilityLiveRegion="polite">
        {[0, 1, 2].map((i) => (
          <Dot key={i} index={i} still={still} />
        ))}
      </View>
    </View>
  );
}

/** True for a moment each time `key` changes, so the typing dots can show before the new message. Never delays when `skip` is set. */
export function useTypingDelay(key: string, skip: boolean, ms = 320): boolean {
  const [typing, setTyping] = useState(!skip);
  const [seen, setSeen] = useState(key);
  if (seen !== key) {
    setSeen(key);
    setTyping(!skip);
  }
  useEffect(() => {
    if (!typing) return;
    const id = setTimeout(() => setTyping(false), ms);
    return () => clearTimeout(id);
  }, [typing, key, ms]);
  return typing;
}

/** A row of answer chips that wraps. */
export function ChipRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.chips}>{children}</View>;
}

const styles = StyleSheet.create({
  botRow: { flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'flex-end', gap: 8 },
  userRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  userRowAvatar: { alignItems: 'flex-end', gap: 8 },
  userAvatar: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  bubble: { maxWidth: '88%', borderRadius: 20, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 12, gap: 6 },
  // the assistant's bubble leaves room for its badge
  botBubble: { flexShrink: 1, borderBottomStartRadius: 6 },
  badge: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  botLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  // compact reply chip
  userBubble: { borderBottomEndRadius: 6, paddingVertical: 8, paddingHorizontal: 14, maxWidth: '80%' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 16 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
