import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ConversationView } from '../chat/thread/ConversationView';
import { ThreadComposer } from '../chat/thread/ThreadComposer';
import { useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import { useTheme } from '../ui/ThemeProvider';
import { getChat } from './chatApi';
import type { ChatMessageRow, ThreadStatus } from './chatApi';
import { CareError, careError } from './careError';
import { careErrorKey } from './careText';

export const POLL_MS = 15000;

interface Props { api: ApiClient | null; intakeId: string | null; focused: boolean; pollMs?: number }

/**
 * The patient's own conversation with the doctor's APPROVED replies. Polls GET chat with `since` while the screen is focused and the
 * patient is connected; stops on blur or unmount. The server only ever shows a doctor message after a doctor approved it.
 */
export function MyCareThread({ api, intakeId, focused, pollMs = POLL_MS }: Props) {
  const t = useT();
  const { colors } = useTheme();
  const [rows, setRows] = useState<ChatMessageRow[]>([]);
  const [replied, setReplied] = useState(false);
  const [status, setStatus] = useState<ThreadStatus | null>(null);
  const [error, setError] = useState<CareError | null>(null);
  const lastId = useRef(0);
  const inFlight = useRef(false);
  const stopped = useRef(false);

  const load = useCallback(async () => {
    if (!api || !intakeId || inFlight.current || stopped.current) return;
    inFlight.current = true;
    try {
      for (let i = 0; i < 5; i++) { // follow moreAvailable, a few pages at most per tick
        const page = await getChat(api, intakeId, lastId.current > 0 ? { since: lastId.current, limit: 100 } : { limit: 100 });
        if (stopped.current) return;
        lastId.current = Math.max(lastId.current, page.lastId);
        // after a danger sign, only the reply approved for it counts: an earlier one was written before it
        setReplied(page.status === 'doctor_replied' || (page.doctorReplied && page.status !== 'escalated'));
        setStatus(page.status);
        setRows((r) => {
          const seen = new Set(r.map((m) => m.id));
          return [...r, ...page.messages.filter((m) => m.role !== 'assistant' && !seen.has(m.id))];
        });
        setError(null);
        if (!page.moreAvailable) break;
      }
    } catch (e) {
      if (!stopped.current) { const ce = careError(e); setError(ce); if (ce.kind === 'region') stopped.current = true; /* no retry loop */ }
    } finally { inFlight.current = false; }
  }, [api, intakeId]);

  useEffect(() => {
    stopped.current = false;
    if (!api || !intakeId || !focused) return;
    void load();
    const timer = setInterval(() => { void load(); }, pollMs);
    return () => { stopped.current = true; clearInterval(timer); };
  }, [api, intakeId, focused, pollMs, load]);

  if (!api) return <Card tone="gray"><AppText variant="body">{t('care.threadNotConnected')}</AppText></Card>;
  if (!intakeId) return <Card tone="gray"><AppText variant="body">{t('care.threadNoIntake')}</AppText></Card>;
  // A reply to a case sent while it was safe (SD-3) is never shown once a danger sign has stopped it: it must not read as the answer.
  const shown = status === 'escalated' || status === 'doctor_replied' ? rows.filter((m) => m.meta.sentCase !== true) : rows;
  // The server can stop a case again after a doctor replied (a new danger sign). Any reply still shown was written before it.
  const earlierReply = status === 'escalated' && shown.some((m) => m.role === 'doctor');
  return (
    <View style={styles.stack}>
      {earlierReply ? (
        <View style={styles.stack} accessibilityRole="alert">
          <AppText variant="h2" color={colors.danger} accessibilityRole="header">{t('urgent.title')}</AppText>
          <AppText variant="body">{t('care.threadEarlierReply')}</AppText>
        </View>
      ) : null}
      <AppText variant="secondary">{t('care.threadIntro')}</AppText>
      {replied ? <AppText variant="h2" color={colors.accentText} accessibilityRole="header">{t('care.threadDoctorReplied')}</AppText> : null}
      {shown.length === 0 && !error ? <AppText variant="body">{t('care.threadEmpty')}</AppText> : null}
      <ConversationView items={shown.map((m) => ({ id: String(m.id), mine: m.role !== 'doctor',
        author: m.role === 'doctor' ? t('care.doctorName') : t('care.you'), text: m.text }))} />
      {error ? <AppText variant="secondary" accessibilityRole="alert">{t(careErrorKey(error))}</AppText> : null}
      {/* after a danger sign there is no message box, not even an off one: the screen keeps to urgent help */}
      {status === 'escalated' ? null : <ThreadComposer value="" onChange={() => undefined} onSend={() => undefined} sendLabel={t('care.send')}
        inputLabel={t('care.inputLabel')} placeholder={t('care.inputHint')} offReason={t('care.threadReplyOff')} />}
      <Button label={t('care.refresh')} variant="outline" onPress={() => { void load(); }} />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
