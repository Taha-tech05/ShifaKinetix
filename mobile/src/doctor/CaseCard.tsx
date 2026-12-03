import { Ionicons } from '@expo/vector-icons';
import { I18nManager, StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import type { TKey } from '../i18n';
import type { CaseRow } from '../server/cases';
import { useT } from '../store/settings';
import { GlassCard } from '../ui/GlassCard';
import { useTheme } from '../ui/ThemeProvider';
import { CareBadge } from './CareBadge';
import { CARE_LABEL, careKey } from './careLevel';
import { initials } from './DoctorPage';
import { agoParts } from './time';

/** One case: patient, region, care-level badge, time since it was sent and the gate's first reason. Tap opens its doctor report. */
export function CaseCard({ row, onPress }: { row: CaseRow; onPress: () => void }) {
  const { colors } = useTheme();
  const t = useT();
  const name = row.patientName ?? t('doctorUi.patient');
  const area = t(`care.area.${row.region}` as TKey);
  const ago = agoParts(row.createdAt);
  const care = t(CARE_LABEL[careKey(row.verdict, row.level)]);
  const reason = row.topReason ?? (row.verdict === 'SAFE' ? t('doctorUi.noDangerSigns') : row.verdict ? t('doctorUi.reasonNone') : t('doctorUi.notChecked'));
  return (
    <GlassCard row airy onPress={onPress} accessibilityLabel={`${name}. ${area}. ${care}. ${reason}`}>
      <View style={[styles.avatar, { backgroundColor: colors.accentFill }]}>
        <AppText variant="bodyStrong" color={colors.onAccent}>{initials(name)}</AppText>
      </View>
      <View style={styles.col}>
        <View style={styles.top}>
          <AppText variant="bodyStrong" numberOfLines={1} style={styles.grow}>{name}</AppText>
          <AppText variant="secondary" color={colors.muted}>{t(ago.key, { n: ago.n })}</AppText>
        </View>
        <AppText variant="secondary" color={colors.muted} numberOfLines={1}>{area}</AppText>
        <View style={styles.top}>
          <CareBadge verdict={row.verdict} level={row.level} small />
          {row.waiting ? <AppText variant="secondary" color={colors.text} style={styles.bold}>{t('serverUi.waiting')}</AppText> : null}
        </View>
        <AppText variant="secondary" color={colors.text} numberOfLines={2}>{reason}</AppText>
      </View>
      <Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.muted} />
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  col: { flex: 1, gap: 4 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  grow: { flex: 1 },
  bold: { fontWeight: '700' },
});
