import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import { AppText } from '../../../components/AppText';
import { CaseCard } from '../../../doctor/CaseCard';
import { DoctorPage, openCase } from '../../../doctor/DoctorPage';
import { listSent } from '../../../doctor/sentApi';
import { threadsApi } from '../../../doctor/threadsApi';
import { loadLatest } from '../../../server/cases';
import type { CaseRow } from '../../../server/cases';
import { useDoctorApi } from '../../../server/doctorAccess';
import { useT } from '../../../store/settings';
import { GlassCard } from '../../../ui/GlassCard';
import { SectionHeader } from '../../../ui/SectionHeader';
import { useTheme } from '../../../ui/ThemeProvider';

interface Summary { urgent: number | null; unread: number | null; awaiting: number | null; rows: CaseRow[] | null }
const EMPTY: Summary = { urgent: null, unread: null, awaiting: null, rows: null };

/**
 * Doctor home, laid out like the patient's Home. Only reachable through the doctor RoleGate. Each number comes from the server;
 * one that could not be read is shown as "–", never as 0.
 *  - Urgent cases: assessments whose last recorded gate run was a red flag.
 *  - Unread messages: conversations escalated to a doctor that no doctor has answered yet (the server keeps no read marker).
 *  - Awaiting reply: cases a patient sent to a doctor that have no reply yet.
 */
export default function DoctorHome() {
  const { colors } = useTheme();
  const t = useT();
  const doctor = useDoctorApi();
  const api = doctor?.api;
  const [sum, setSum] = useState<Summary>(EMPTY);
  const [refreshing, setRefreshing] = useState(false);
  const ticket = useRef(0);
  const load = useCallback(async () => {
    if (!api) return;
    const mine = ++ticket.current;
    setRefreshing(true);
    const [latest, threads, sent] = await Promise.allSettled([loadLatest(api, 3), threadsApi.list(api, { status: 'escalated', limit: 1 }), listSent(api, 0)]);
    if (mine !== ticket.current) return;
    setSum({
      urgent: latest.status === 'fulfilled' ? latest.value.urgent : null,
      rows: latest.status === 'fulfilled' ? latest.value.rows : null,
      unread: threads.status === 'fulfilled' ? threads.value.total : null,
      awaiting: sent.status === 'fulfilled' ? sent.value.cases.filter((c) => c.state === 'sent').length : null,
    });
    setRefreshing(false);
  }, [api]);
  useEffect(() => { const tk = ticket; void Promise.resolve().then(load); return () => { tk.current++; }; }, [load]);
  const chevron = I18nManager.isRTL ? 'chevron-back' : 'chevron-forward';
  const num = (n: number | null) => (n === null ? '–' : String(n));
  const stats = [
    { key: 'urgent', n: sum.urgent, label: t('doctorUi.statUrgent'), icon: 'warning-outline' as const },
    { key: 'unread', n: sum.unread, label: t('doctorUi.statUnread'), icon: 'mail-unread-outline' as const },
    { key: 'awaiting', n: sum.awaiting, label: t('doctorUi.statAwaiting'), icon: 'time-outline' as const },
  ];
  return (
    <DoctorPage refreshing={refreshing} onRefresh={() => void load()}>
      <View style={styles.stats}>
        {stats.map((s) => (
          <GlassCard key={s.key} airy padding={12} style={styles.stat} accessibilityLabel={`${s.label}: ${num(s.n)}`}>
            <Ionicons name={s.icon} size={20} color={colors.accentText} />
            <AppText variant="h2">{num(s.n)}</AppText>
            <AppText variant="secondary" color={colors.muted}>{s.label}</AppText>
          </GlassCard>
        ))}
      </View>

      <SectionHeader title={t('doctorUi.latestCases')} />
      {sum.rows && sum.rows.length === 0 ? <AppText color={colors.muted}>{t('doctorUi.casesEmpty')}</AppText> : null}
      {sum.rows ? sum.rows.map((r) => <CaseCard key={r.id} row={r} onPress={() => openCase(r.id, r.patientName)} />) : null}
      <AppText variant="bodyStrong" color={colors.accentText} accessibilityRole="link" onPress={() => router.push('/doctor/cases' as never)}>{t('doctorUi.seeAllCases')}</AppText>

      <GlassCard airy row onPress={() => router.push('/doctor/threads' as never)} accessibilityLabel={t('dashboards.messagesTitle')}>
        <View style={[styles.disc, { backgroundColor: colors.accentTint }]}><Ionicons name="chatbubbles-outline" size={22} color={colors.accentText} /></View>
        <View style={styles.grow}>
          <AppText variant="bodyStrong">{t('dashboards.messagesTitle')}</AppText>
          <AppText variant="secondary" color={colors.muted}>{t('dashboards.messagesBody')}</AppText>
        </View>
        <Ionicons name={chevron} size={20} color={colors.muted} />
      </GlassCard>
      <GlassCard airy row onPress={() => router.push('/doctor/sent' as never)} accessibilityLabel={t('sentCases.title')}>
        <View style={[styles.disc, { backgroundColor: colors.accentTint }]}><Ionicons name="mail-open-outline" size={22} color={colors.accentText} /></View>
        <View style={styles.grow}>
          <AppText variant="bodyStrong">{t('sentCases.title')}</AppText>
          <AppText variant="secondary" color={colors.muted}>{t('sentCases.cardBody')}</AppText>
        </View>
        <Ionicons name={chevron} size={20} color={colors.muted} />
      </GlassCard>
    </DoctorPage>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, gap: 2 },
  grow: { flex: 1, gap: 2 },
  disc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
