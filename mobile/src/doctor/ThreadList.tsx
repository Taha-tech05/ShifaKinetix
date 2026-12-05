import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chip } from '../components/Chip';
import { t } from '../i18n';
import type { TKey } from '../i18n';
import { Problem } from '../server/ServerScreen';
import type { ApiClient } from '../storage/apiClient';
import { spacing } from '../theme';
import { CARD_STAGGER_MS, enterDown, SkeletonLines } from '../ui/motion';
import { useTheme } from '../ui/ThemeProvider';
import { UrgencyEdge } from './urgencyAccent';
import { PAGE_SIZE, THREAD_STATUSES, threadsApi } from './threadsApi';
import type { ThreadStatus, ThreadSummary } from './threadsApi';

const FILTER_LABEL: Record<ThreadStatus, TKey> = { open: 'doctorThreads.filterOpen', escalated: 'doctorThreads.filterEscalated', doctor_replied: 'doctorThreads.filterReplied' };
const STATUS_LABEL: Record<ThreadStatus, TKey> = { open: 'doctorThreads.statusOpen', escalated: 'doctorThreads.statusEscalated', doctor_replied: 'doctorThreads.statusReplied' };

/** Opens one conversation. */
export const openThread = (intakeId: string) => router.push(`/doctor/threads/${encodeURIComponent(intakeId)}` as never);

function Row({ item }: { item: ThreadSummary }) {
  const { colors } = useTheme();
  const escalated = item.status === 'escalated';
  const name = item.patientName?.trim() || t('doctorThreads.patientFallback', { id: item.patientId });
  const status = t(STATUS_LABEL[item.status]);
  return (
    <Card onPress={() => openThread(item.intakeId)} accessibilityLabel={`${name}. ${status}. ${t('doctorThreads.messageCount', { n: item.messageCount })}`}
      style={[styles.card, escalated ? { borderColor: colors.dangerBorder } : null]}>
      <UrgencyEdge urgency={escalated ? 'ESCALATED' : 'ACTIVE'} />
      <View style={styles.rowTop}>
        <AppText variant="bodyStrong" color={colors.text} style={styles.grow}>{name}</AppText>
        <View style={[styles.badge, { backgroundColor: escalated ? colors.dangerTint : colors.accentTint }]}>
          <Ionicons name={escalated ? 'warning-outline' : 'chatbubble-ellipses-outline'} size={16} color={escalated ? colors.dangerDark : colors.accentText} />
          <AppText variant="secondary" color={escalated ? colors.dangerDark : colors.accentText} style={styles.bold}>{status}</AppText>
        </View>
      </View>
      {escalated ? <AppText variant="secondary" color={colors.dangerDark} style={styles.bold}>{t('doctorThreads.escalatedMark')}</AppText> : null}
      <AppText variant="secondary" color={colors.muted}>{t('doctorThreads.messageCount', { n: item.messageCount })}</AppText>
    </Card>
  );
}

/** The doctor's list of conversations: status filter, newest first, paged. Receives a connection the SERVER confirmed as a doctor. */
export function ThreadList({ api }: { api: ApiClient }) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const [filter, setFilter] = useState<ThreadStatus>('escalated');
  const [items, setItems] = useState<ThreadSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const ticket = useRef(0);

  const load = useCallback(async (status: ThreadStatus, offset: number, mark = true) => {
    const mine = ++ticket.current;
    if (mark) { setBusy(true); if (offset === 0) setError(''); }
    try {
      const page = await threadsApi.list(api, { status, limit: PAGE_SIZE, offset });
      if (mine !== ticket.current) return;
      setItems((old) => (offset === 0 ? page.threads : [...old, ...page.threads]));
      setTotal(page.total);
      setError('');
    } catch (e) {
      if (mine !== ticket.current) return;
      setError(e instanceof Error ? e.message : t('doctorThreads.errorTitle'));
    } finally { if (mine === ticket.current) setBusy(false); }
  }, [api]);

  // The first load for a filter (busy is already true then); later loads come from the buttons below.
  useEffect(() => { const tk = ticket; void Promise.resolve().then(() => load(filter, 0, false)); return () => { tk.current++; }; }, [filter, load]);
  const choose = (s: ThreadStatus) => { if (s === filter) return; setItems([]); setTotal(0); setError(''); setBusy(true); setFilter(s); };

  const more = items.length < total;
  return (
    <View style={styles.col}>
      <View style={styles.chips} accessibilityRole="tablist">
        {THREAD_STATUSES.map((s) => <Chip key={s} label={t(FILTER_LABEL[s])} selected={filter === s} onPress={() => choose(s)} />)}
      </View>
      <Button variant="outline" icon="refresh-outline" label={t('doctorThreads.refresh')} disabled={busy} onPress={() => void load(filter, 0)} />
      {error ? <><Problem text={`${t('doctorThreads.errorTitle')}. ${error}`} /><Button variant="outline" label={t('doctorThreads.retry')} onPress={() => void load(filter, 0)} /></> : null}
      {busy && items.length === 0 && !error ? <View style={styles.col}><SkeletonLines /><AppText accessibilityRole="alert" color={colors.muted}>{t('doctorThreads.loading')}</AppText></View> : null}
      {!busy && !error && items.length === 0 ? <AppText color={colors.muted}>{t('doctorThreads.empty')}</AppText> : null}
      {items.map((it, i) => (
        <Animated.View key={it.intakeId} entering={enterDown(reduceMotion, i, CARD_STAGGER_MS)}><Row item={it} /></Animated.View>
      ))}
      {more && !error ? <Button label={t('doctorThreads.loadMore')} disabled={busy} onPress={() => void load(filter, items.length)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  col: { gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  grow: { flex: 1 },
  card: { paddingStart: 20 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: 10, borderRadius: 14 },
  bold: { fontWeight: '700' },
});
