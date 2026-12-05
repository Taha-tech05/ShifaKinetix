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
import { UrgencyEdge } from './urgencyAccent';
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
  const key = careKey(row.verdict, row.level);
  return (
    <GlassCard row onPress={onPress} accessibilityLabel={`${name}. ${area}. ${care}. ${reason}`} style={styles.card}>
      <UrgencyEdge urgency={key} />
      <View style={[styles.avatar, { backgroundColor: colors.accentTint, borderColor: colors.line }]}>
        <AppText variant="bodyStrong" color={colors.accentText}>{initials(name)}</AppText>
      </View>
      <View style={styles.col}>
        <View style={styles.top}>
          <AppText variant="bodyStrong" numberOfLines={1} style={styles.grow}>{name}</AppText>
          <CareBadge verdict={row.verdict} level={row.level} small />
        </View>
        {/* two-column metadata: where, and how long ago (plus "waiting" when the server says so) */}
        <View style={styles.meta}>
          <View style={styles.cell}>
            <Ionicons name="body-outline" size={14} color={colors.muted} />
            <AppText variant="secondary" color={colors.muted} numberOfLines={1} style={styles.grow}>{area}</AppText>
          </View>
          <View style={styles.cell}>
            <Ionicons name="time-outline" size={14} color={colors.muted} />
            <AppText variant="secondary" color={colors.muted} numberOfLines={1} style={styles.grow}>{t(ago.key, { n: ago.n })}</AppText>
          </View>
        </View>
        {row.waiting ? <AppText variant="secondary" color={colors.text} style={styles.bold}>{t('serverUi.waiting')}</AppText> : null}
        <AppText variant="secondary" color={colors.text} numberOfLines={2}>{reason}</AppText>
      </View>
      <Ionicons name={I18nManager.isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.muted} />
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { paddingStart: 20 },
  avatar: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  meta: { flexDirection: 'row', gap: 12 },
  cell: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  col: { flex: 1, gap: 4 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  grow: { flex: 1 },
  bold: { fontWeight: '700' },
});
