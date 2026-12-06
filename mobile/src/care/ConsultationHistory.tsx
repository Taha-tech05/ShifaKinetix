import { StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Card } from '../components/Card';
import type { RegionKey } from '../regions/registry';
import type { PatientReport } from '../reports/validation';
import { useT } from '../store/settings';
import { useTheme } from '../ui/ThemeProvider';
import type { ChatMessageRow } from './chatApi';
import type { CheckInRecord } from './followUpApi';

interface Props {
  region: string | null;
  createdAt?: string;
  report: PatientReport | null;
  /** The AI chat on this assessment (the assistant's questions and what the patient answered), oldest first. */
  chat: ChatMessageRow[];
  checkIns: CheckInRecord[];
}

/** Everything the patient did in one consultation, read back: the area, the result, the assistant chat and the check-ins. Read only. */
export function ConsultationHistory({ region, createdAt, report, chat, checkIns }: Props) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View style={styles.stack} testID="consultation-history">
      <Card>
        <AppText variant="bodyStrong">{t('care.pinnedReport')}</AppText>
        {region ? <AppText>{`${t('care.historyArea')}: ${t(`care.area.${region as RegionKey}` as never)}`}</AppText> : null}
        {createdAt ? <AppText variant="secondary">{createdAt.slice(0, 10)}</AppText> : null}
        {report?.status === 'READY' ? <>
          <AppText variant="bodyStrong">{t('result.title')}</AppText>
          {(report.musclesThatMayBeInvolved ?? []).map((name) => <AppText key={name}>{name}</AppText>)}
          <AppText variant="secondary">{report.guidance}</AppText>
        </> : report?.message ? <AppText>{report.message}</AppText> : null}
      </Card>
      <Card tone="gray">
        <AppText variant="bodyStrong" accessibilityRole="header">{t('care.historyChat')}</AppText>
        {chat.length === 0 ? <AppText variant="secondary">{t('care.historyNoChat')}</AppText> : chat.map((m) => (
          <View key={m.id} style={styles.line}>
            <AppText variant="secondary" color={m.role === 'patient' ? colors.accentText : colors.muted} style={styles.who}>
              {m.role === 'patient' ? t('care.historyYou') : t('care.historyAssistant')}
            </AppText>
            <AppText>{m.text}</AppText>
          </View>
        ))}
      </Card>
      {checkIns.length > 0 ? (
        <Card tone="gray">
          <AppText variant="bodyStrong" accessibilityRole="header">{t('followUp.historyTitle')}</AppText>
          {checkIns.map((c) => <CheckInLines key={c.id} c={c} />)}
        </Card>
      ) : null}
    </View>
  );
}

/** One past check-in, written out: the date, how the patient felt, what the safety questions showed and any note. */
export function CheckInLines({ c }: { c: CheckInRecord }) {
  const t = useT();
  const { colors } = useTheme();
  return (
    <View style={styles.line}>
      <AppText variant="bodyStrong">{c.at.slice(0, 10)}</AppText>
      <AppText>{t('checkIn.pastHow', { status: t(`checkIn.${c.status}` as const) })}</AppText>
      {c.gateVerdict !== 'SAFE'
        ? <AppText variant="secondary" color={colors.caution}>{t('followUp.wasEscalated')}</AppText>
        : <AppText variant="secondary">{t('checkIn.pastSafety')}</AppText>}
      {c.note ? <AppText variant="secondary">{t('checkIn.pastNote', { note: c.note })}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  line: { gap: 2, paddingVertical: 4 },
  who: { fontWeight: '700' },
});
