import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { useT } from '../store/settings';
import { useTheme } from '../ui/ThemeProvider';
import { font } from '../ui/theme';

/**
 * Shown before each movement question: stop if the pain is sharp or there is numbness or tingling.
 * PLACEHOLDER text, awaiting clinician review: the tag is always shown with it. Not a medical threshold.
 */
export function MovementNote() {
  const { colors } = useTheme();
  const t = useT();
  return (
    // the tint sits on a near-solid base (sheetFallback), so its contrast does not depend on what the 3D scene shows behind the sheet
    <View style={[styles.base, { backgroundColor: colors.sheetFallback }]}>
      <View
        accessible
        accessibilityLabel={`${t('chat.movementNote')} ${t('chat.movementNoteTag')}`}
        style={[styles.box, { backgroundColor: colors.cautionTint, borderColor: colors.cautionBase }]}
      >
        <Ionicons name="warning-outline" size={20} color={colors.caution} />
        <View style={styles.text}>
          <Text style={[font.body, { color: colors.text }]}>{t('chat.movementNote')}</Text>
          <Text style={[font.caption, styles.tag, { color: colors.text }]}>{t('chat.movementNoteTag')}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: 18 },
  box: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 18, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10 },
  text: { flex: 1, gap: 2 },
  tag: { fontSize: 12, lineHeight: 16, fontWeight: '700' },
});
