import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { AnnotationCard } from '../chat/AnnotationCard';
import { readAnnotation } from '../chat/annotation';
import type { Annotation } from '../chat/annotation';
import { LiveComposer } from '../chat/live/LiveComposer';
import { BotBubble, UserBubble } from '../ui/chat';
import { ConsultationHistory, CheckInLines } from './ConsultationHistory';
import { SafetyNote } from './SafetyNote';
import { PinnedBox } from './threadFooter';
import { useSettings, useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import type { PatientReport } from '../reports/validation';
import { useTheme } from '../ui/ThemeProvider';
import { HelperCallout, OfflineBanner, RetryBanner, SyncBadge } from '../ui/feedback';
import { getChat, sendChat } from './chatApi';
import type { ChatLang, ChatMessageRow, DoctorMessaging, ThreadStatus } from './chatApi';
import { CareError, careError } from './careError';
import { careErrorKey } from './careText';
import { detect } from '../description/localDetector';
import { savedIntakeLevel, savedIntakeRegion } from './phoneAssessment';
import { canUseComposer, composerDecision, COMPOSER_MAX, newClientMessageId, nextRetryMs, shouldKeepRetrying } from './patientComposer';
import { CheckIn } from './CheckIn';
import { useReplyWatch } from './replyWatch';
import { getFollowUp, isConcern, listCheckIns } from './followUpApi';
import type { CheckInRecord, FollowUpState } from './followUpApi';

export const POLL_MS = 15000;

/** A doctor's 3D annotation, from the parsed field when the API layer gives it, else from the message meta. Only doctor messages. */
function annotationOf(m: ChatMessageRow): Annotation | null {
  if (m.role !== 'doctor') return null;
  const parsed = (m as ChatMessageRow & { annotation?: Annotation | null }).annotation;
  return parsed !== undefined ? parsed : readAnnotation(m.meta);
}

/**
 * The patient <-> doctor conversation only: the doctor's approved replies and what the patient wrote to the doctor here (sent with
 * `to: 'doctor'`, or, on a thread a danger sign has raised where the server keeps no `to`, with this box's own clientMessageId).
 * The AI chat on the same assessment (its questions, the patient's answers such as "Yes" or "Side", typed chat words) is not part
 * of it and is left out of this view; it is still stored and still shown to the doctor in the doctor report.
 */
export function isDoctorConversation(m: ChatMessageRow): boolean {
  if (m.role === 'doctor') return true;
  if (m.role !== 'patient') return false;
  return m.meta.to === 'doctor' || typeof m.meta.clientMessageId === 'string';
}

type ThreadBlock = { kind: 'messages'; rows: ChatMessageRow[] } | { kind: 'annotation'; row: ChatMessageRow; annotation: Annotation };
/** The thread in its own order: runs of plain messages as bubbles, a doctor's annotated reply as its own card. Nothing is dropped. */
function threadBlocks(rows: ChatMessageRow[]): ThreadBlock[] {
  const out: ThreadBlock[] = [];
  for (const m of rows) {
    const a = annotationOf(m);
    const last = out[out.length - 1];
    if (a) out.push({ kind: 'annotation', row: m, annotation: a });
    else if (last && last.kind === 'messages') last.rows.push(m);
    else out.push({ kind: 'messages', rows: [m] });
  }
  return out;
}

interface Props {
  api: ApiClient | null;
  intakeId: string | null;
  focused: boolean;
  pollMs?: number;
  /** The urgent takeover screen: no message box there, only the call and the way to a doctor. */
  urgent?: boolean;
  region?: string;
  createdAt?: string;
  /** My Care: the consultation report is pinned at the top, also for a thread opened straight from "Open conversation". */
  pinReport?: boolean;
}

/**
 * The patient's own conversation with the doctor's APPROVED replies. Polls GET chat with `since` while the screen is focused and the
 * patient is connected; stops on blur or unmount. The server only ever shows a doctor message after a doctor approved it.
 */
export function MyCareThread({ api, intakeId, focused, pollMs = POLL_MS, urgent = false, region: reportRegion, createdAt, pinReport = false }: Props) {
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
  const [lastText, setLastText] = useState('');
  const [aiRows, setAiRows] = useState<ChatMessageRow[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [notSent, setNotSent] = useState(false);
  const [rateLimited, setRateLimited] = useState(false);
  const [problem, setProblem] = useState<Parameters<typeof t>[0] | null>(null);
  const [danger, setDanger] = useState(false);
  const [showCheckIn, setShowCheckIn] = useState(false);
  const [patientReport, setPatientReport] = useState<PatientReport | null>(null);
  const [queued, setQueued] = useState<{ id: string; text: string; attempt: number } | null>(null);
  const [followUp, setFollowUp] = useState<FollowUpState | null>(null);
  const [checkIns, setCheckIns] = useState<CheckInRecord[]>([]);
  const [followUpTick, setFollowUpTick] = useState(0);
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
        // the conversation is open on screen: its newest doctor reply counts as read (My Care stops marking it)
        useReplyWatch.getState().noteLatest(intakeId, page.lastDoctorMessageId);
        useReplyWatch.getState().markSeen(intakeId, page.lastDoctorMessageId);
        // after a danger sign, only the reply approved for it counts: an earlier one was written before it
        setReplied(page.status === 'doctor_replied' || (page.doctorReplied && page.status !== 'escalated'));
        setStatus(page.status);
        setMessaging(page.doctorMessaging ?? null);
        setRows((r) => {
          const seen = new Set(r.map((m) => m.id));
          return [...r, ...page.messages.filter((m) => isDoctorConversation(m) && !seen.has(m.id))];
        });
        // the AI chat on the same assessment is not shown in this conversation; it is kept for the history view
        setAiRows((r) => {
          const seen = new Set(r.map((m) => m.id));
          return [...r, ...page.messages.filter((m) => !isDoctorConversation(m) && m.role !== 'doctor' && !seen.has(m.id))];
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
    // The pinned report belongs to a known assessment (its date, or a My Care consultation opened before the list loaded).
    if (createdAt || pinReport) void api.patientReport(intakeId).then(setPatientReport).catch(() => setPatientReport(null));
    void load();
    const timer = setInterval(() => { void load(); }, pollMs);
    return () => { stopped.current = true; clearInterval(timer); };
  }, [api, intakeId, focused, pollMs, load, createdAt, pinReport]);

  // A scheduled check-in and the past ones. Only asked for once a doctor has engaged with the case (a reply or a schedule);
  // a thread with no doctor action never asks, and an older server that lacks the route simply shows the old button.
  useEffect(() => {
    if (!api || !intakeId || !focused) return;
    if (!(replied || status === 'escalated')) return;
    let live = true;
    void getFollowUp(api, intakeId).then((v) => { if (live) setFollowUp(v); }).catch(() => { if (live) setFollowUp(null); });
    void listCheckIns(api, intakeId).then((v) => { if (live) setCheckIns(v); }).catch(() => { if (live) setCheckIns([]); });
    return () => { live = false; };
  }, [api, intakeId, focused, replied, status, followUpTick]);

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
      await sendChat(api, intakeId, text, lang, region ?? reportRegion ?? undefined, { to: 'doctor', clientMessageId: id });
      return 'sent';
    } catch (e) {
      const ce = careError(e);
      if (ce.kind === 'rate') return 'rate';
      setProblem(careErrorKey(ce));
      return 'failed';
    }
  }, [api, intakeId, lang, region, reportRegion]);

  const send = async (typed?: string) => {
    const text = (typed ?? lastText).trim();
    if (!text || busy || queued) return;
    setLastText(text);
    setProblem(null); setSaved(false); setNotSent(false); setRateLimited(false);
    // The phone checks the same shared list as the server first. A hit only adds a warning: it never answers or clears anything.
    const hits = detect(text, region ?? reportRegion ?? null);
    setDanger(!!hits && hits.length > 0);
    const id = newClientMessageId();
    setBusy(true);
    const outcome = await deliver(id, text);
    setBusy(false);
    if (outcome === 'sent') { setSaved(true); void load(); }
    else if (outcome === 'rate') { setRateLimited(true); setQueued({ id, text, attempt: 0 }); }
    else setNotSent(true);
  };

  // A 429 keeps the words in the outbox and retries with backoff, never a tight loop. The limit never hides 1122.
  useEffect(() => {
    if (!queued || !api || !intakeId) return;
    const keep = shouldKeepRetrying(queued.attempt);
    const timer = setTimeout(() => {
      if (!keep) { setLastText(queued.text); setNotSent(true); setQueued(null); return; }
      void (async () => {
        setBusy(true);
        const outcome = await deliver(queued.id, queued.text);
        setBusy(false);
        if (outcome === 'sent') { setSaved(true); setQueued(null); setRateLimited(false); void load(); }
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
  const decision = composerDecision({ urgent, status, level, region: region ?? reportRegion ?? null, lang, server: messaging, doctorReplied: replied || rows.some((m) => m.role === 'doctor') });
  const canWrite = (replied || rows.some((m) => m.role === 'doctor')) && canUseComposer(decision) && !decision.offReason;
  return (
    <View style={styles.stack}>
      <OfflineBanner />
      <Button variant="outline" label={t(showHistory ? 'care.historyHide' : 'care.historyShow')} onPress={() => setShowHistory((v) => !v)} />
      {showHistory ? <ConsultationHistory region={reportRegion ?? region} createdAt={createdAt} report={patientReport} chat={aiRows} checkIns={checkIns} /> : null}
      {earlierReply ? (
        <View style={[styles.stack, styles.alert, { backgroundColor: colors.dangerTint, borderColor: colors.dangerBorder }]} accessibilityRole="alert">
          <AppText variant="h2" color={colors.danger} accessibilityRole="header">{t('urgent.title')}</AppText>
          <AppText variant="body">{t('care.threadEarlierReply')}</AppText>
        </View>
      ) : null}
      <AppText variant="secondary">{t('care.threadIntro')}</AppText>
      {replied ? <AppText variant="h2" color={colors.accentText} accessibilityRole="header">{t('care.threadDoctorReplied')}</AppText> : null}
      {followUp?.due && !urgent && status !== 'escalated' ? (
        <Card tone="gray" style={{ borderColor: colors.cautionBase, borderWidth: 1 }}>
          <AppText variant="bodyStrong" accessibilityRole="header">{t('followUp.dueTitle')}</AppText>
          <AppText variant="secondary">{t('followUp.dueBody')}</AppText>
          <CheckIn api={api} intakeId={intakeId} region={reportRegion ?? region ?? undefined}
            onSent={() => setFollowUpTick((n) => n + 1)} />
        </Card>
      ) : null}
      {followUp && !followUp.due && followUp.completedAt ? (
        <Card tone="gray" style={isConcern(followUp) ? { borderColor: colors.cautionBase, borderWidth: 1 } : undefined}>
          <AppText variant="bodyStrong" accessibilityRole="alert">
            {t(isConcern(followUp) ? 'followUp.waitingDoctor' : 'followUp.doctorWillReview')}
          </AppText>
          {followUp.lastCheckIn ? (
            <AppText variant="secondary">{t('followUp.lastCheckIn', { when: followUp.lastCheckIn.at.slice(0, 10) })}</AppText>
          ) : null}
        </Card>
      ) : null}
      {shown.length === 0 && !error ? <AppText variant="body">{t('care.threadEmpty')}</AppText> : null}
      <SafetyNote testID="safety-note" text={t('care.waitingSafety')} />
      {status === 'open' && !replied && level?.toUpperCase() === 'URGENT' ? <AppText variant="secondary" accessibilityRole="alert">{t('care.urgentWait')}</AppText> : null}
      {threadBlocks(shown).map((b) => (b.kind === 'annotation'
        ? <AnnotationCard key={`a${b.row.id}`} annotation={b.annotation} note={b.row.text} testID={`annotation-${b.row.id}`} />
        : <View key={`c${b.rows[0].id}`} style={styles.stack}>{b.rows.map((m) => (m.role === 'doctor'
          ? <BotBubble key={m.id} actor="doctor" name={t('care.doctorName')} label={`${t('care.doctorName')}: ${m.text}`}>{m.text}</BotBubble>
          : <UserBubble key={m.id} text={m.text} avatar />))}</View>))}
      {checkIns.length > 0 && !showHistory ? (
        <View style={styles.stack}>
          <AppText variant="bodyStrong" accessibilityRole="header">{t('followUp.historyTitle')}</AppText>
          {checkIns.map((c) => <Card key={c.id} tone="gray"><CheckInLines c={c} /></Card>)}
        </View>
      ) : null}
      {error ? (error.kind === 'region'
        ? <HelperCallout testID="thread-error" icon="alert-circle-outline" text={t(careErrorKey(error))} />
        : <RetryBanner testID="thread-error" message={t(careErrorKey(error))} onRetry={() => { void load(); }} />) : null}
      {replied && !urgent && !followUp ? <>
        <Button variant="outline" label={t('checkIn.open')} onPress={() => setShowCheckIn((v) => !v)} />
        {showCheckIn ? <CheckIn api={api} intakeId={intakeId} region={reportRegion} /> : null}
      </> : null}
      {/* Only inside a doctor thread, never on the urgent screen or at EMERGENCY (DEC-9). */}
      {canUseComposer(decision) || !(urgent || level === 'EMERGENCY') ? (
        <PinnedBox>
          <View style={styles.stack}>
            {danger ? <AppText variant="secondary" color={colors.danger} accessibilityRole="alert">{t('care.composerDanger')}</AppText> : null}
            {/* the box opens once a doctor message is in the thread (or the server says the doctor replied); until then it only says so */}
            <LiveComposer draft={null} canType={canWrite} processing={busy || !!queued}
              inputLabel={t('care.inputLabel')} placeholder={canWrite ? t('care.inputHint') : t('care.composerLocked')}
              onSendDraft={() => undefined} onSendText={(v) => { setSaved(false); setDanger(false); void send(v); }} />
            {!canWrite && canUseComposer(decision) && decision.offReason ? <HelperCallout icon="information-circle-outline" text={t(decision.offReason)} /> : null}
            {queued ? <SyncBadge state="queued" testID="message-sync" /> : saved ? <SyncBadge state="synced" testID="message-sync" /> : null}
            {saved ? <AppText variant="secondary" color={colors.accentText} accessibilityRole="alert">{t('care.messageSaved')}</AppText> : null}
            {rateLimited ? <HelperCallout testID="rate-limit" icon="time-outline" text={t('care.rateLimit1122')} /> : null}
            {notSent ? <RetryBanner testID="message-not-sent" message={t('care.messageNotSent')} busy={busy} onRetry={() => { void send(lastText); }} /> : null}
            {problem ? <HelperCallout testID="message-problem" icon="alert-circle-outline" text={t(problem)} /> : null}
          </View>
        </PinnedBox>
      ) : null}
      {/* no "Check for replies" button: the thread polls while it is open, and My Care marks a conversation with a new reply */}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 }, alert: { padding: 14, borderRadius: 20, borderWidth: 1 } });
