import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import type { Level, Verdict } from '../gate/evaluate';
import { AppText } from '../components/AppText';
import { useT } from '../store/settings';
import { useTheme } from '../ui/ThemeProvider';
import { CARE_ICON, CARE_LABEL, careColors, careKey } from './careLevel';

/** The care level of a case as a badge: text and icon always, never colour alone. Colours come from the theme. */
export function CareBadge({ verdict, level, small = false }: { verdict: Verdict | null | undefined; level: Level | null | undefined; small?: boolean }) {
  const { colors } = useTheme();
  const t = useT();
  const key = careKey(verdict, level);
  const c = careColors(key, colors);
  return (
    <View accessible accessibilityLabel={t(CARE_LABEL[key])} style={[styles.badge, small && styles.small, { backgroundColor: c.bg, borderColor: c.border }]}>
      <Ionicons name={CARE_ICON[key]} size={small ? 14 : 16} color={c.fg} />
      <AppText variant="secondary" color={c.fg} style={styles.text}>{t(CARE_LABEL[key])}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 30, paddingHorizontal: 10, borderRadius: 15, borderWidth: 1.5 },
  small: { minHeight: 26, paddingHorizontal: 8 },
  text: { fontWeight: '800' },
});
