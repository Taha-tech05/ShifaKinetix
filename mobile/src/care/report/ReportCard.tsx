// One card of the patient's final report (redesign, Taha 2026-12-05). Presentation only: a solid rounded surface with an
// optional heading, entering with the shared card stagger (none under reduced motion).
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { AppText } from '../../components/AppText';
import { radius } from '../../theme';
import { CARD_STAGGER_MS, enterDown } from '../../ui/motion';
import { useTheme } from '../../ui/ThemeProvider';

export function ReportCard({ title, index = 0, testID, children }: { title?: string; index?: number; testID?: string; children?: ReactNode }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      testID={testID}
      entering={enterDown(reduceMotion, index, CARD_STAGGER_MS)}
      style={[styles.card, { backgroundColor: colors.cardFill, borderColor: colors.line }]}
    >
      {title ? (
        <AppText variant="h3" color={colors.text} accessibilityRole="header">
          {title}
        </AppText>
      ) : null}
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, padding: 16, borderRadius: radius.card, borderWidth: 1 },
});
