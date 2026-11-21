import { Ionicons } from '@expo/vector-icons';
import { I18nManager, Pressable, StyleSheet, Text } from 'react-native';
import { useT } from '../../store/settings';
import { useTheme } from '../../ui/ThemeProvider';
import { MIN_TOUCH, font } from '../../ui/theme';

/** The "earlier answers" handle of the compact state. The history itself is the list's own rows (read-only), shown when it is open. */
export function EarlierHandle({ count, open, onToggle }: { count: number; open: boolean; onToggle: () => void }) {
  const { colors } = useTheme();
  const t = useT();
  if (count === 0) return null;
  const label = open ? t('chat.hideEarlier') : t('chat.earlierAnswers');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }} onPress={onToggle} style={[styles.handle, { borderColor: colors.lineStrong, backgroundColor: colors.bubble }]}>
      <Ionicons name={open ? 'chevron-down' : I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.muted} />
      <Text style={[font.caption, styles.label, { color: colors.muted }]}>{`${label} (${count})`}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  handle: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: MIN_TOUCH, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  label: { fontWeight: '700' },
});
