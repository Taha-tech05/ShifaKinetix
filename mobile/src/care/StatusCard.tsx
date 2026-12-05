// "Your status": the patient's care level as a high-contrast summary card (redesign, Taha 2026-12-05). Presentation only:
// it shows the gate's verdict and level as they are, with an icon and words (never colour alone), and never a score or condition.
// On the final report it is also the hero card: `children` carries the existing next-step guidance under a "Next step" heading.
import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { AppText } from '../components/AppText';
import { CARE_ICON, CARE_LABEL, careColors, careKey } from '../doctor/careLevel';
import type { Level, Verdict } from '../gate/evaluate';
import type { TKey } from '../i18n';
import { useT } from '../store/settings';
import { enterDown, useShake } from '../ui/motion';
import { useTheme } from '../ui/ThemeProvider';

const LINE: Record<ReturnType<typeof careKey>, TKey | null> = {
  EMERGENCY: 'ux.seekUrgent', URGENT: 'ux.seekUrgent', SOON: 'triage.soonTitle', ROUTINE: null, CLARIFY: 'ux.clarifyWhy', NONE: null,
};

export function StatusCard({ verdict, level, testID = 'status-card', children, enter = false }: {
  verdict: Verdict | null | undefined; level: Level | null | undefined; testID?: string;
  /** Next-step guidance (existing text only), shown under a "Next step" heading. */
  children?: ReactNode;
  /** Enter as the first card of a staggered stack. */
  enter?: boolean;
}) {
  const t = useT();
  const reduceMotion = useReducedMotion();
  const { colors } = useTheme();
  const key = careKey(verdict, level);
  const c = careColors(key, colors);
  const danger = key === 'EMERGENCY' || key === 'URGENT';
  const shake = useShake(danger);
  const line = LINE[key];
  // the left accent bar carries the level colour; the card itself stays a solid surface so the text keeps full contrast
  const accent = danger ? colors.danger : key === 'ROUTINE' ? colors.safeBase : key === 'NONE' ? colors.lineStrong : colors.cautionBase;
  return (
    <Animated.View testID={testID} entering={enter ? enterDown(reduceMotion, 0) : undefined} style={[styles.card, { backgroundColor: colors.cardFill, borderColor: danger ? colors.dangerBorder : colors.line }, shake]}>
      <View style={[styles.accent, { backgroundColor: accent }]} />
      <View style={styles.body}>
        <AppText variant="secondary" color={colors.muted} style={styles.kicker}>{t('ux.yourStatus')}</AppText>
        <View accessible accessibilityLabel={`${t('ux.careLevel')}: ${t(CARE_LABEL[key])}`} style={[styles.badge, { backgroundColor: c.bg, borderColor: c.border }]}>
          <Ionicons name={CARE_ICON[key]} size={18} color={c.fg} />
          <AppText variant="bodyStrong" color={c.fg}>{t(CARE_LABEL[key])}</AppText>
        </View>
        {line ? <AppText variant="secondary" color={danger ? colors.dangerDark : colors.text}>{t(line)}</AppText> : null}
        {children ? (
          <View testID={`${testID}-next`} style={[styles.next, { borderTopColor: colors.line }]}>
            <AppText variant="secondary" color={colors.muted} style={styles.kicker}>{t('uxReport.nextStep')}</AppText>
            {children}
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  accent: { width: 5 },
  body: { flex: 1, gap: 8, padding: 14 },
  kicker: { fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  next: { gap: 6, paddingTop: 10, marginTop: 2, borderTopWidth: StyleSheet.hairlineWidth },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', minHeight: 32, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1 },
});
