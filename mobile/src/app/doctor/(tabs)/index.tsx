import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { AppText } from '../../../components/AppText';
import { CaseCard } from '../../../doctor/CaseCard';
import { DoctorPage, openCase } from '../../../doctor/DoctorPage';
import { listSent } from '../../../doctor/sentApi';
import { threadsApi } from '../../../doctor/threadsApi';
import { loadLatest } from '../../../server/cases';
import type { CaseRow } from '../../../server/cases';
import { useDoctorApi } from '../../../server/doctorAccess';
import { useT } from '../../../store/settings';
import { RetryBanner } from '../../../ui/feedback';
import { GlassCard } from '../../../ui/GlassCard';
import { CARD_STAGGER_MS, enterDown, SkeletonLines } from '../../../ui/motion';
import { softShadow } from '../../../ui/theme';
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
  const reduceMotion = useReducedMotion();
  const t = useT();
  const doctor = useDoctorApi();
  const api = doctor?.api;
  const [sum, setSum] = useState<Summary>(EMPTY);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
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
    setFailed([latest, threads, sent].some((r) => r.status === 'rejected'));
    setRefreshing(false);
  }, [api]);
  useEffect(() => { const tk = ticket; void Promise.resolve().then(load); return () => { tk.current++; }; }, [load]);
  const chevron = I18nManager.isRTL ? 'chevron-back' : 'chevron-forward';
  const num = (n: number | null) => (n === null ? '–' : String(n));
  const tiles = [
    { key: 'unread', n: sum.unread, label: t('doctorUi.statUnread'), icon: 'mail-unread-outline' as const },
    { key: 'awaiting', n: sum.awaiting, label: t('doctorUi.statAwaiting'), icon: 'time-outline' as const },
  ];
  // the pill only says what the server's number says: nothing while it is unknown
  const pill = sum.urgent === null ? null : sum.urgent > 0
    ? { label: t('uxDoctorPages.needsAttention'), bg: colors.danger, fg: colors.onAccent, icon: 'alert-circle' as const }
    : { label: t('uxDoctorPages.noUrgent'), bg: colors.safeTint, fg: colors.safe, icon: 'checkmark-circle' as const };
  const links = [
    { key: 'threads', href: '/doctor/threads', icon: 'chatbubbles-outline' as const, title: t('dashboards.messagesTitle'), body: t('dashboards.messagesBody') },
    { key: 'sent', href: '/doctor/sent', icon: 'mail-open-outline' as const, title: t('sentCases.title'), body: t('sentCases.cardBody') },
  ];
  return (
    <DoctorPage refreshing={refreshing} onRefresh={() => void load()}>
      {/* high-contrast priority summary: the urgent count from the server, never a guessed 0 */}
      <Animated.View entering={enterDown(reduceMotion)} accessible accessibilityLabel={`${t('doctorUi.statUrgent')}: ${num(sum.urgent)}`}
        style={[styles.priority, { backgroundColor: colors.userBubble }, softShadow(colors)]}>
        <View style={styles.priorityHead}>
          <AppText variant="secondary" color={colors.onUserBubble} style={styles.bold}>{t('uxDoctorPages.priority')}</AppText>
          {pill ? (
            <View style={[styles.pill, { backgroundColor: pill.bg }]}>
              <Ionicons name={pill.icon} size={14} color={pill.fg} />
              <AppText variant="secondary" color={pill.fg} style={styles.bold}>{pill.label}</AppText>
            </View>
          ) : null}
        </View>
        <View style={styles.priorityRow}>
          <AppText variant="display" color={colors.onUserBubble}>{num(sum.urgent)}</AppText>
          <AppText variant="bodyStrong" color={colors.onUserBubble} style={styles.grow}>{t('doctorUi.statUrgent')}</AppText>
          <Ionicons name="warning-outline" size={24} color={colors.onUserBubble} />
        </View>
      </Animated.View>

      <View style={styles.tiles}>
        {tiles.map((s, i) => (
          <Animated.View key={s.key} entering={enterDown(reduceMotion, i + 1, CARD_STAGGER_MS)} style={styles.tile}>
            <GlassCard padding={14} style={styles.tileCard} accessibilityLabel={`${s.label}: ${num(s.n)}`}>
              <View style={[styles.disc, styles.discSmall, { backgroundColor: colors.accentTint }]}><Ionicons name={s.icon} size={18} color={colors.accentText} /></View>
              <AppText variant="h2">{num(s.n)}</AppText>
              <AppText variant="secondary" color={colors.muted}>{s.label}</AppText>
            </GlassCard>
          </Animated.View>
        ))}
      </View>

      {/* a part that could not be loaded stays unknown ("–"), with an amber Retry that runs the same explicit load */}
      {failed && !refreshing ? <RetryBanner message={t('uxTabs.doctorHomeFailed')} onRetry={() => void load()} /> : null}

      <SectionHeader title={t('doctorUi.latestCases')} />
      {sum.rows === null && !(failed && !refreshing) ? <SkeletonLines label={t('serverUi.casesLoading')} /> : null}
      {sum.rows && sum.rows.length === 0 ? <AppText color={colors.muted}>{t('doctorUi.casesEmpty')}</AppText> : null}
      {sum.rows ? sum.rows.map((r) => <CaseCard key={r.id} row={r} onPress={() => openCase(r.id, r.patientName)} />) : null}
      <AppText variant="bodyStrong" color={colors.accentText} accessibilityRole="link" onPress={() => router.push('/doctor/cases' as never)} style={styles.link}>{t('doctorUi.seeAllCases')}</AppText>

      {links.map((l, i) => (
        <Animated.View key={l.key} entering={enterDown(reduceMotion, i + 3, CARD_STAGGER_MS)}>
          <GlassCard row onPress={() => router.push(l.href as never)} accessibilityLabel={l.title}>
            <View style={[styles.disc, { backgroundColor: colors.accentTint }]}><Ionicons name={l.icon} size={22} color={colors.accentText} /></View>
            <View style={styles.grow}>
              <AppText variant="bodyStrong">{l.title}</AppText>
              <AppText variant="secondary" color={colors.muted}>{l.body}</AppText>
            </View>
            <Ionicons name={chevron} size={20} color={colors.muted} />
          </GlassCard>
        </Animated.View>
      ))}
    </DoctorPage>
  );
}

const styles = StyleSheet.create({
  priority: { borderRadius: 26, padding: 18, gap: 10 },
  priorityHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  priorityRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 10, minHeight: 28 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1 },
  tileCard: { gap: 4, borderRadius: 20, flex: 1 },
  grow: { flex: 1, gap: 2 },
  bold: { fontWeight: '700' },
  link: { minHeight: 44, textAlignVertical: 'center' },
  disc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  discSmall: { width: 34, height: 34, borderRadius: 17 },
});
