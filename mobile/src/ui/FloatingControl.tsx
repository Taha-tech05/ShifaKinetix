import { Ionicons } from '@expo/vector-icons';
import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { useTheme } from './ThemeProvider';
import { MIN_TOUCH, font } from './theme';

interface Props {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  /** Show the label next to the icon (a pill) instead of the icon alone (a round button). */
  showLabel?: boolean;
  tone?: 'normal' | 'danger';
  /** Flip the icon in right-to-left layouts (arrows). */
  mirror?: boolean;
  selected?: boolean;
  /** Short visible text next to the icon (e.g. the language code), when it differs from the spoken label. */
  text?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** Round or pill solid button that floats over the screen (back, replay, re-focus, reset view, language, theme...). Dips to 0.97 when pressed. */
export function FloatingControl({ icon, label, onPress, showLabel = false, tone = 'normal', mirror = false, selected = false, text, testID, style }: Props) {
  const { colors } = useTheme();
  const fg = selected ? colors.onAccent : tone === 'danger' ? colors.danger : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { minWidth: MIN_TOUCH, height: MIN_TOUCH, borderColor: selected ? colors.accentFill : colors.sheetBorder, backgroundColor: selected ? colors.accentFill : colors.controlFill, shadowColor: colors.shadow },
        pressed && styles.pressed,
        style,
      ]}
    >
      <View style={styles.row}>
        <Ionicons name={icon} size={22} color={fg} style={mirror && I18nManager.isRTL ? { transform: [{ scaleX: -1 }] } : undefined} />
        {showLabel || text ? <Text style={[font.caption, { color: fg, fontWeight: '700' }]}>{text ?? label}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12,
    shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 3 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.97 }] },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
