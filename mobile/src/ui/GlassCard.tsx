import { Pressable, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { useTheme } from './ThemeProvider';
import { corner, softShadow } from './theme';

interface Props {
  children?: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** Kept for callers; since the redesign every card is solid (no blur). */
  blur?: boolean;
  /** More transparent fill (the dashboard): the background shade shows through. */
  airy?: boolean;
  row?: boolean;
  padding?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

/** Solid elevated card (redesign): white or slate surface, 1px border, large radius, soft shadow. No translucent glass. */
export function GlassCard({ children, onPress, accessibilityLabel, airy = false, row = false, padding = 16, radius = corner.card, style }: Props) {
  const { colors } = useTheme();
  const base: ViewStyle = {
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    backgroundColor: airy ? colors.dashFill : colors.cardFill,
    padding,
    ...softShadow(colors),
    ...(row ? { flexDirection: 'row', alignItems: 'center', gap: 12 } : null),
  };
  const inner = <>{children}</>;
  // not pressable: a label still reaches the screen reader, read as one unit
  if (!onPress) return <View style={[base, style]} accessible={accessibilityLabel ? true : undefined} accessibilityLabel={accessibilityLabel}>{inner}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [base, { minHeight: 48 }, pressed && { opacity: 0.92, transform: [{ scale: 0.97 }] }, style]}>
      {inner}
    </Pressable>
  );
}
