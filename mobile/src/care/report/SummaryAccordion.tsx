// "Your assessment summary" (redesign, Taha 2026-12-05): a collapsible card, closed by default, with a compact two-column grid
// of what is already on the phone (the tapped region and the answered questions). Read-only: changing an answer stays with
// "Review answers".
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { AppText } from '../../components/AppText';
import { useT } from '../../store/settings';
import { radius } from '../../theme';
import { CARD_STAGGER_MS, enterDown, PressScale } from '../../ui/motion';
import { useTheme } from '../../ui/ThemeProvider';

export type SummaryRow = { key: string; label: string; value: string };

export function SummaryAccordion({ region, answers, index = 0 }: { region: SummaryRow | null; answers: SummaryRow[]; index?: number }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!region && answers.length === 0) return null;
  const cell = (r: SummaryRow) => (
    <View key={r.key} style={[styles.cell, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <AppText variant="secondary" color={colors.muted}>{r.label}</AppText>
      <AppText variant="secondary" color={colors.text} style={styles.bold}>{r.value}</AppText>
    </View>
  );
  return (
    <Animated.View testID="summary-accordion" entering={enterDown(reduceMotion, index, CARD_STAGGER_MS)} style={[styles.card, { backgroundColor: colors.cardFill, borderColor: colors.line }]}>
      <PressScale
        testID="summary-toggle"
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={open ? t('uxReport.summaryHide') : t('uxReport.summaryShow')}
        onPress={() => setOpen((o) => !o)}
        style={styles.header}
      >
        <AppText variant="h3" color={colors.text} style={styles.title}>{t('uxReport.summaryTitle')}</AppText>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.muted} />
      </PressScale>
      {open ? (
        <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(200)} style={styles.body}>
          {region ? <View style={styles.grid}>{cell(region)}</View> : null}
          {answers.length > 0 ? (
            <>
              <AppText variant="secondary" color={colors.muted} style={styles.bold}>{t('uxReport.answeredQuestions')}</AppText>
              <View style={styles.grid}>{answers.map(cell)}</View>
            </>
          ) : null}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  header: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  title: { flex: 1 },
  body: { gap: 8, paddingHorizontal: 16, paddingBottom: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { flexBasis: 140, flexGrow: 1, gap: 2, padding: 10, borderRadius: radius.md, borderWidth: 1 },
  bold: { fontWeight: '700' },
});
