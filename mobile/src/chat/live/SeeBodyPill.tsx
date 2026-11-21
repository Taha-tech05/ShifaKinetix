import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useT } from '../../store/settings';
import { useTheme } from '../../ui/ThemeProvider';
import { MIN_TOUCH, font } from '../../ui/theme';

/** "See the body": the host collapses the sheet with the sheet's own snap; the patient can drag it back. No automatic snapping here. */
export function SeeBodyPill({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('chat.seeBody')} onPress={onPress} style={[styles.pill, { borderColor: colors.lineStrong, backgroundColor: colors.controlFill }]}>
      <Ionicons name="body-outline" size={18} color={colors.text} />
      <Text style={[font.caption, styles.text, { color: colors.text }]}>{t('chat.seeBody')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: MIN_TOUCH, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  text: { fontWeight: '700' },
});
