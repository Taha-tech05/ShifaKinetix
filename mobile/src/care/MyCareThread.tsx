import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ConversationView } from '../chat/thread/ConversationView';
import { ThreadComposer } from '../chat/thread/ThreadComposer';
import { useSettings, useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import { useTheme } from '../ui/ThemeProvider';
import { getChat, sendChat } from './chatApi';
import type { ChatLang, ChatMessageRow, DoctorMessaging, ThreadStatus } from './chatApi';
import { CareError, careError } from './careError';
import { careErrorKey } from './careText';
import { detect } from '../description/localDetector';
import { savedIntakeLevel, savedIntakeRegion } from './phoneAssessment';
import { canUseComposer, composerDecision, COMPOSER_MAX, newClientMessageId, nextRetryMs, shouldKeepRetrying } from './patientComposer';

export const POLL_MS = 15000;

interface Props {
  api: ApiClient | null;
  intakeId: string | null;
  focused: boolean;
  pollMs?: number;
  /** The urgent takeover screen: no message box there, only the call and the way to a doctor. */
  urgent?: boolean;
}

/**
 * The patient's own conversation with the doctor's APPROVED replies. Polls GET chat with `since` while the screen is focused and the
 * patient is connected; stops on blur or unmount. The server only ever shows a doctor message after a doctor approved it.
 */
export function MyCareThread({ api, intakeId, focused, pollMs = POLL_MS, urgent = false }: Props) {
  const t = useT();
  const language = useSettings((s) => s.language);
  const lang: ChatLang = language === 'ur' ? 'ur' : language === 'roman' ? 'roman' : 'en';
  const { colors } = useTheme();
  const [rows, setRows] = useState<ChatMessageRow[]>([]);
  const [replied, setReplied] = useState(false);
  const [status, setStatus] = useState<ThreadStatus | null>(null);
  const [messaging, setMessaging] = useState<DoctorMessaging | null>(null);
  const [error, setError] = useState<CareError | null>(null);
  const [region, setRegion] = useState<string | null>(null);
  const [level, setLevel] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [notSent, setNotSent] = useState(false);
  const [rateLimited, setRateLimited] = useState(false);
  const [problem, setProblem] = useState<Parameters<typeof t>[0] | null>(null);
  const [danger, setDanger] = useState(false);
  const [queued, setQueued] = useState<{ id: string; text: string; attempt: number } | null>(null);
  const lastId = useRef(0);
  const inFlight = useRef(false);
  const stopped = useRef(false);

  const load = useCallback(async () => {
    if (!api || !intakeId || inFlight.current || stopped.current) return;
    inFlight.current = true;
    try {
      for (let i = 0; i < 5; i++) { // follow moreAvailable, a few pages at most per tick
        const opts = { ...(lastId.current > 0 ? { since: lastId.current } : {}), limit: 100, include: 'messaging' as const };
        // An older server refuses `include`: fall back to the plain page rather than lose the conversation.
        const page = await getChat(api, intakeId, opts).catch(async (e) => {
          if (e instanceof CareError && e.status === 422) {
            const plain = { ...(lastId.current > 0 ? { since: lastId.current } : {}), limit: 100 };
            return getChat(api, intakeId, plain);
          }
          throw e;
        });
        if (stopped.current) return;
        lastId.current = Math.max(lastId.current, page.lastId);
        // after a danger sign, only the reply approved for it counts: an earlier one was written before it
        setReplied(page.status === 'doctor_replied' || (page.doctorReplied && page.status !== 'escalated'));
        setStatus(page.status);
        setMessaging(page.doctorMessaging ?? null);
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

  // What the box needs to know: the region, the care level and whether this language's warning signs can be checked.
  useEffect(() => {
    if (!intakeId) return;
    let active = true;
    void Promise.all([savedIntakeRegion(intakeId), savedIntakeLevel(intakeId)]).then(([r, l]) => {
      if (!active) return;
      setRegion(r ?? null);
      setLevel(l ?? null);
    });
    return () => { active = false; };
  }, [intakeId]);

  const deliver = useCallback(async (id: string, text: string): Promise<'sent' | 'rate' | 'failed'> => {
    if (!api || !intakeId) return 'failed';
    try {
      await sendChat(api, intakeId, text, lang, region ?? undefined, { to: 'doctor', clientMessageId: id });
      return 'sent';
    } catch (e) {
      const ce = careError(e);
      if (ce.kind === 'rate') return 'rate';
      setProblem(careErrorKey(ce));
      return 'failed';
    }
  }, [api, intakeId, lang, region]);

  const send = async () => {
    const text = draft.trim();
    if (!text || busy || queued) return;
    setProblem(null); setSaved(false); setNotSent(false); setRateLimited(false);
    // The phone checks the same shared list as the server first. A hit only adds a warning: it never answers or clears anything.
    const hits = detect(text, region);
    setDanger(!!hits && hits.length > 0);
    const id = newClientMessageId();
    setBusy(true);
    const outcome = await deliver(id, text);
    setBusy(false);
    if (outcome === 'sent') { setDraft(''); setSaved(true); void load(); }
    else if (outcome === 'rate') { setRateLimited(true); setQueued({ id, text, attempt: 0 }); }
    else setNotSent(true);
  };

  // A 429 keeps the words in the outbox and retries with backoff, never a tight loop. The limit never hides 1122.
  useEffect(() => {
    if (!queued || !api || !intakeId) return;
    const keep = shouldKeepRetrying(queued.attempt);
    const timer = setTimeout(() => {
      if (!keep) { setDraft(queued.text); setNotSent(true); setQueued(null); return; }
      void (async () => {
        setBusy(true);
        const outcome = await deliver(queued.id, queued.text);
        setBusy(false);
        if (outcome === 'sent') { setDraft(''); setSaved(true); setQueued(null); setRateLimited(false); void load(); }
        else if (outcome === 'rate') setQueued({ ...queued, attempt: queued.attempt + 1 });
        else { setQueued(null); setNotSent(true); }
      })();
    }, keep ? nextRetryMs(queued.attempt) : 0);
    return () => clearTimeout(timer);
  }, [queued, api, intakeId, deliver, load]);

  if (!api) return <Card tone="gray"><AppText variant="body">{t('care.threadNotConnected')}</AppText></Card>;
  if (!intakeId) return <Card tone="gray"><AppText variant="body">{t('care.threadNoIntake')}</AppText></Card>;
  // A reply to a case sent while it was safe (SD-3) is never shown once a danger sign has stopped it: it must not read as the answer.
  const shown = status === 'escalated' || status === 'doctor_replied' ? rows.filter((m) => m.meta.sentCase !== true) : rows;
  // The server can stop a case again after a doctor replied (a new danger sign). Any reply still shown was written before it.
  const earlierReply = status === 'escalated' && shown.some((m) => m.role === 'doctor');
  const decision = composerDecision({ urgent, status, level, region, lang, server: messaging });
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
      {/* Only inside a doctor thread, never on the urgent screen or at EMERGENCY (DEC-9). */}
      {canUseComposer(decision) ? (
        <View style={styles.stack}>
          <AppText variant="secondary" color={colors.muted}>{t('care.composerNotice')}</AppText>
          {danger ? <AppText variant="secondary" color={colors.danger} accessibilityRole="alert">{t('care.composerDanger')}</AppText> : null}
          <ThreadComposer value={draft} onChange={(v) => { setDraft(v); setSaved(false); setDanger(false); }} onSend={() => { void send(); }}
            sendLabel={t('care.send')} inputLabel={t('care.inputLabel')} placeholder={t('care.inputHint')}
            busy={busy || !!queued} offReason={decision.offReason ? t(decision.offReason) : null} maxLength={COMPOSER_MAX} />
          {saved ? <AppText variant="secondary" color={colors.accentText} accessibilityRole="alert">{t('care.messageSaved')}</AppText> : null}
          {rateLimited ? <AppText variant="secondary" color={colors.danger} accessibilityRole="alert">{t('care.rateLimit1122')}</AppText> : null}
          {notSent ? <AppText variant="secondary" accessibilityRole="alert">{t('care.messageNotSent')}</AppText> : null}
          {problem ? <AppText variant="secondary" accessibilityRole="alert">{t(problem)}</AppText> : null}
        </View>
      ) : null}
      <Button label={t('care.refresh')} variant="outline" onPress={() => { void load(); }} />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
