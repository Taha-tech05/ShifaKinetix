import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { useTheme } from './ThemeProvider';
import { MIN_TOUCH, font } from './theme';
import { tapHaptic } from './motion';

interface Props {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  selected?: boolean;
  onPress?: () => void;
  /** What a screen reader says, when the visible label alone would not tell two chips apart. Default: the label. */
  accessibilityLabel?: string;
  /** A large chip for answers inside the chat (min height 52). */
  large?: boolean;
  /** A tighter chip for inline chat answers (pill quick reply, min height 48). */
  compact?: boolean;
  /**
   * A compact answer pill (chat intake and narrowing follow-up options, laid out in a wrapping row): solid card surface with a 1px border,
   * min height 44 (48 with the hit slop), selected = solid accent. Quiet emphasis keeps the muted text (Not sure, Skip).
   */
  pill?: boolean;
  /** Chat answers: primary = the real options (accent outline), quiet = Not sure / Skip (muted, lighter outline). Both sit on the bubble fill so text stays readable over the 3D scene. */
  emphasis?: 'primary' | 'quiet';
  disabled?: boolean;
  /** Colour role of the chip when it is only a tag (not pressable): e.g. "May be involved". */
  tone?: 'default' | 'region' | 'involved' | 'warn' | 'ai';
  style?: StyleProp<ViewStyle>;
}

/** Pill chip (filter or quick-reply answer). Unselected: crisp outline on a solid fill. Selected: solid accent. Dips to 0.97 when pressed. Tags can carry a colour role. */
export function Chip({ label, icon, selected = false, onPress, accessibilityLabel, large = false, compact = false, pill = false, emphasis, disabled = false, tone = 'default', style }: Props) {
  const { colors } = useTheme();
  const role =
    tone === 'region' ? { bg: colors.pin, fg: colors.onAccent, border: colors.pin }
    : tone === 'involved' ? { bg: colors.involvedTint, fg: colors.involved, border: colors.involved }
    : tone === 'warn' ? { bg: colors.cautionTint, fg: colors.caution, border: colors.cautionBase }
    : tone === 'ai' ? { bg: colors.aiTint, fg: colors.ai, border: colors.ai }
    : null;
  const bg = role ? role.bg : selected ? colors.accentFill : emphasis || pill ? colors.sheetSurface : 'transparent';
  const fg = role ? role.fg : selected ? colors.onAccent : emphasis === 'quiet' ? colors.muted : colors.text;
  const border = role ? role.border : selected ? colors.accentFill : pill ? colors.sheetBorder : emphasis === 'primary' ? colors.accentFill : emphasis === 'quiet' ? colors.line : colors.lineStrong;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled || !onPress}
      hitSlop={compact || pill ? { top: 2, bottom: 2 } : undefined}
      onPress={onPress ? () => { void tapHaptic(); return onPress(); } : undefined}
      style={({ pressed }) => [styles.chip, { minHeight: large ? 52 : MIN_TOUCH, backgroundColor: bg, borderColor: border }, compact && styles.compact, pill && styles.pill, pressed && styles.pressed, disabled && { opacity: 0.5 }, style]}
    >
      {icon ? <Ionicons name={icon} size={20} color={fg} /> : null}
      <Text style={[font.caption, styles.label, { color: fg }]} numberOfLines={compact || pill ? 6 : 3}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: 1.5 },
  compact: { paddingHorizontal: 14, paddingVertical: 6 },
  pill: { minHeight: 44, maxWidth: '100%', paddingHorizontal: 16, paddingVertical: 11, borderWidth: 1 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.97 }] },
  label: { fontWeight: '700', textAlign: 'center' },
});
