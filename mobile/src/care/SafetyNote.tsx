import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { useT } from '../store/settings';
import { useTheme } from '../ui/ThemeProvider';

/**
 * A long safety sentence folded under one small icon, so it does not take the screen. Tapping the icon opens or closes the text.
 * The wording itself is unchanged and is always one tap away.
 */
export function SafetyNote({ text, testID }: { text: string; testID?: string }) {
  const { colors } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.wrap}>
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={t('care.safetyInfo')} accessibilityState={{ expanded: open }}
        hitSlop={8} onPress={() => setOpen((v) => !v)}
        style={[styles.icon, { backgroundColor: colors.cautionTint, borderColor: colors.cautionBorder }]}>
        <Ionicons name={open ? 'close' : 'information-circle-outline'} size={20} color={colors.cautionBase} />
      </Pressable>
      {open ? (
        <View accessibilityRole="alert" style={[styles.text, { backgroundColor: colors.cautionTint, borderColor: colors.cautionBorder }]}>
          <AppText variant="secondary" color={colors.text}>{text}</AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6, alignItems: 'flex-start' },
  icon: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  text: { alignSelf: 'stretch', borderRadius: 14, borderWidth: 1, padding: 10 },
});
