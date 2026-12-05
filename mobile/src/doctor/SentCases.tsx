import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ThreadComposer } from '../chat/thread/ThreadComposer';
import type { TKey } from '../i18n';
import { Problem } from '../server/ServerScreen';
import { useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import { spacing } from '../theme';
import { CARD_STAGGER_MS, enterDown, SkeletonLines } from '../ui/motion';
import { useTheme } from '../ui/ThemeProvider';
import { UrgencyEdge } from './urgencyAccent';
import { CaseAssignment } from './CaseAssignment';
import { CheckInsPanel } from './CheckInsPanel';
import { FollowUpChips } from './FollowUpChips';
import { CaseReport } from './ThreadDetail';
import { openThread } from './ThreadList';
import { openSentCase } from './SentCaseDetail';
import { listSent, replyProblem, replySent } from './sentApi';
import type { SentCase } from './sentApi';

const MAX_REPLY = 2000;
const STATE_LABEL: Record<SentCase['state'], TKey> = { not_sent: 'sentCases.stateNotSent', sent: 'sentCases.stateSent',
  replied: 'sentCases.stateReplied', escalated: 'sentCases.stateEscalated' };

function SentRow({ api, item, reload }: { api: ApiClient; item: SentCase; reload: () => void }) {
  const t = useT();
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<TKey | null>(null);
  const name = item.patientName?.trim() || t('doctorThreads.patientFallback', { id: item.patientId });
  const area = item.region ? t(`care.area.${item.region}` as TKey) : '';

  const reply = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    setProblem(null);
    try {
      await replySent(api, item.intakeId, text.trim());
      reload();
    } catch (e) { setProblem(replyProblem(e)); } finally { setBusy(false); }
  };

  return (
    <Card style={[styles.card, item.state === 'escalated' ? { borderColor: colors.dangerBorder } : null]}>
      <UrgencyEdge urgency={item.state === 'escalated' ? 'ESCALATED' : item.state === 'replied' ? 'ROUTINE' : 'ACTIVE'} />
      <AppText variant="bodyStrong" color={colors.text}>{name}</AppText>
      <AppText variant="secondary" color={colors.muted}>{[area, item.sentAt ?? ''].filter(Boolean).join(' · ')}</AppText>
      <AppText variant="secondary" color={item.state === 'escalated' ? colors.dangerDark : colors.text}>{t(STATE_LABEL[item.state])}</AppText>
      <Button icon="arrow-forward" label={t('uxWorkspace.openCase')} onPress={() => openSentCase(item.intakeId, item.patientName, item.region)} />
      <CaseAssignment api={api} intakeId={item.intakeId} />
      <CaseReport api={api} id={item.intakeId} />
      {item.state === 'sent' || item.state === 'replied' ? <FollowUpChips api={api} intakeId={item.intakeId} /> : null}
      <CheckInsPanel api={api} intakeId={item.intakeId} />
      {item.state === 'escalated'
        ? <Button variant="outline" label={t('sentCases.openThread')} onPress={() => openThread(item.intakeId)} /> : null}
      {item.state === 'sent' ? (
        <ThreadComposer value={text} onChange={setText} onSend={() => { void reply(); }} busy={busy} maxLength={MAX_REPLY}
          sendLabel={t(busy ? 'care.sending' : 'sentCases.reply')} inputLabel={t('sentCases.replyLabel')} placeholder={t('sentCases.replyLabel')} />
      ) : null}
      {problem ? <Problem text={t(problem)} /> : null}
      {problem === 'sentCases.escalatedNow' || problem === 'sentCases.already'
        ? <Button variant="outline" label={t('doctorThreads.refresh')} onPress={reload} /> : null}
    </Card>
  );
}

/** Cases patients sent while safe or unclear, newest first. Receives a connection the SERVER confirmed as a doctor. */
export function SentCases({ api }: { api: ApiClient }) {
  const t = useT();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const [items, setItems] = useState<SentCase[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const ticket = useRef(0);

  const load = useCallback(async (offset: number, mark = true) => {
    const mine = ++ticket.current;
    if (mark) { setBusy(true); setFailed(false); }
    try {
      const page = await listSent(api, offset);
      if (mine !== ticket.current) return;
      setItems((old) => (offset === 0 ? page.cases : [...old, ...page.cases.filter((c) => !old.some((o) => o.intakeId === c.intakeId))]));
      setTotal(page.total);
      setFailed(false);
    } catch {
      if (mine === ticket.current) setFailed(true);
    } finally { if (mine === ticket.current) setBusy(false); }
  }, [api]);

  useEffect(() => { const tk = ticket; void Promise.resolve().then(() => load(0, false)); return () => { tk.current++; }; }, [load]);

  return (
    <View style={styles.col}>
      <AppText variant="secondary" color={colors.muted}>{t('sentCases.note')}</AppText>
      <Button variant="outline" icon="refresh-outline" label={t('doctorThreads.refresh')} disabled={busy} onPress={() => { void load(0); }} />
      {failed ? <Problem text={t('sentCases.failed')} /> : null}
      {busy && items.length === 0 && !failed ? <View style={styles.col}><SkeletonLines /><AppText accessibilityRole="alert" color={colors.muted}>{t('doctorThreads.loading')}</AppText></View> : null}
      {!busy && !failed && items.length === 0 ? <AppText color={colors.muted}>{t('sentCases.empty')}</AppText> : null}
      {items.map((it, i) => (
        <Animated.View key={`${it.intakeId}:${it.state}`} entering={enterDown(reduceMotion, i, CARD_STAGGER_MS)}>
          <SentRow api={api} item={it} reload={() => { void load(0); }} />
        </Animated.View>
      ))}
      {items.length < total && !failed ? <Button label={t('doctorThreads.loadMore')} disabled={busy} onPress={() => { void load(items.length); }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  col: { gap: spacing.md },
  card: { paddingStart: 20 },
});
