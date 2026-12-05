import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './ThemeProvider';
import { font, MIN_TOUCH } from './theme';

export interface NavItem {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon?: keyof typeof Ionicons.glyphMap;
  active: boolean;
  onPress: () => void;
  /** Something new behind this tab (a doctor reply not opened yet): a small accent dot on the icon, and these words for a screen reader. */
  badge?: string | null;
}

interface Props {
  items: NavItem[];
}

/** One tab: a plain icon over its label. Accent when selected, muted otherwise; no ring, box or animation. */
function NavButton({ item }: { item: NavItem }) {
  const { colors } = useTheme();
  const fg = item.active ? colors.accentText : colors.muted;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={item.badge ? `${item.label}, ${item.badge}` : item.label}
      accessibilityState={{ selected: item.active }}
      onPress={item.onPress}
      style={styles.tab}
    >
      <View>
        <Ionicons name={item.active && item.activeIcon ? item.activeIcon : item.icon} size={24} color={fg} />
        {item.badge ? <View testID={`tab-badge-${item.key}`} style={[styles.badge, { backgroundColor: colors.accentFill, borderColor: colors.sheetSurface }]} /> : null}
      </View>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[font.caption, styles.label, { color: fg, fontWeight: item.active ? '700' : '500' }]}>
        {item.label}
      </Text>
    </Pressable>
  );
}

/**
 * Solid docked bottom bar (redesign, Taha 2026-12-05): the sheet surface with a hairline top border from the theme, full width,
 * resting on the safe-area bottom inset. Scrollable screens above it keep a bottom padding so their last card is not hidden.
 */
export function GlassNav({ items }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { backgroundColor: colors.sheetSurface, borderTopColor: colors.sheetBorder, paddingBottom: Math.max(insets.bottom, 6) }]}
    >
      {items.map((it) => (
        <NavButton key={it.key} item={it} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', start: 0, end: 0, bottom: 0, flexDirection: 'row', alignItems: 'stretch', borderTopWidth: 1, paddingTop: 6 },
  tab: { flex: 1, minHeight: Math.max(MIN_TOUCH, 52), alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 4 },
  label: { fontSize: 12, lineHeight: 16, textAlign: 'center' },
  // on the icon's top end corner (end, not right: it follows Urdu RTL)
  badge: { position: 'absolute', top: -2, end: -4, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
});
