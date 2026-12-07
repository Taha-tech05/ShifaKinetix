// One case a patient sent while safe or unclear, opened from Sent cases, in the same two-tab case workspace as an escalated
// conversation. Presentation only: the report and the audit are requested only when the doctor asks (each is a recorded doctor view),
// the conversation only when the Patient Chat tab is opened, and every reply goes through the server's own reply route, text filter
// and gate. A case that now has a danger sign is answered in its escalated conversation, never here.
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { getSendState } from '../care/caseSendApi';
import type { CaseSendState } from '../care/caseSendApi';
import type { Annotation } from '../chat/annotation';
import type { Level, Verdict } from '../gate/evaluate';
import type { TKey } from '../i18n';
import { Problem } from '../server/ServerScreen';
import { useT } from '../store/settings';
import { ApiError } from '../storage/apiClient';
import type { ApiClient } from '../storage/apiClient';
import { spacing } from '../theme';
import { OfflineBanner, RetryBanner } from '../ui/feedback';
import { useTheme } from '../ui/ThemeProvider';
import { AssessmentPanel } from './AssessmentPanel';
import { CaseAssignment } from './CaseAssignment';
import { ClinicalScroll, ContextStrip, messageItems, topStructures, useCaseReport, WorkspaceHeader } from './CaseWorkspace';
import type { WorkspaceTab } from './CaseWorkspace';
import { Composer, MessageList, UnsentBubble } from './ChatParts';
import { CheckInsPanel } from './CheckInsPanel';
import { AuditCard, DifferentialCard, FactsCard, HeroCard } from './ClinicalCards';
import { openCase } from './DoctorPage';
import { FollowUpChips } from './FollowUpChips';
import { followUpSent, replyProblem, replySent } from './sentApi';
import { openThread } from './ThreadList';
import { parseDetail } from './threadsApi';
import { buildSoapCard } from './soapDraft';
import { SoapCard } from './SoapCard';
import { threadsApi } from './threadsApi';
import type { ThreadMessage } from './threadsApi';

const STATE_LABEL: Record<CaseSendState['state'], TKey> = { not_sent: 'sentCases.stateNotSent', sent: 'sentCases.stateSent',
  replied: 'sentCases.stateReplied', escalated: 'sentCases.stateEscalated' };

/** The newest patient message id the doctor has read (0 when there is none): what a further reply says it answers. */
export function lastSeenPatientMessage(messages: ThreadMessage[]): number {
  return messages.reduce((m, x) => (x.role === 'patient' && x.id > m ? x.id : m), 0);
}

/** The conversation of a sent case; none yet (404) is an empty conversation, not an error. */
async function loadConversation(api: ApiClient, id: string): Promise<ThreadMessage[]> {
  try {
    const d = parseDetail(await api.call('GET', `/doctor/threads/${encodeURIComponent(id)}`));
    if (d.thread.intakeId !== id) throw new Error('malformed');
    return d.messages;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return [];
    throw e;
  }
}

/** Thrown when a further reply was tried before the conversation was read; already explained on screen. */
const READ_FIRST = new Error('read the conversation first');

interface Props { api: ApiClient; id: string; name?: string | null; region?: string | null; onBack?: () => void }

/** Receives a connection the SERVER confirmed as a doctor. */
export function SentCaseDetail({ api, id, name, region, onBack }: Props) {
  const t = useT();
  const { colors } = useTheme();
  const [tab, setTab] = useState<WorkspaceTab>('clinical');
  const [state, setState] = useState<CaseSendState | null>(null);
  const [stateFailed, setStateFailed] = useState(false);
  const [busy, setBusy] = useState(true);
  const [messages, setMessages] = useState<ThreadMessage[] | null>(null);
  const [chatFailed, setChatFailed] = useState(false);
  const [wantCards, setWantCards] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [unsent, setUnsent] = useState<string | null>(null);
  const [problem, setProblem] = useState<TKey | null>(null);
  const ticket = useRef(0);
  const { report, error: reportError, retry: retryReport } = useCaseReport(api, id, wantCards);

  const loadState = useCallback(async () => {
    const mine = ++ticket.current;
    setBusy(true);
    try {
      const s = await getSendState(api, id);
      if (mine === ticket.current) { setState(s); setStateFailed(false); }
    } catch {
      if (mine === ticket.current) setStateFailed(true);
    } finally { if (mine === ticket.current) setBusy(false); }
  }, [api, id]);
  useEffect(() => { const tk = ticket; void Promise.resolve().then(loadState); return () => { tk.current++; }; }, [loadState]);

  const loadMessages = useCallback(async (): Promise<ThreadMessage[] | null> => {
    try {
      const m = await loadConversation(api, id);
      setMessages(m); setChatFailed(false);
      return m;
    } catch { setChatFailed(true); return null; }
  }, [api, id]);
  // the conversation is requested when the doctor opens Patient Chat (opening it is recorded as a doctor view)
  useEffect(() => {
    if (tab !== 'chat' || messages !== null) return;
    void Promise.resolve().then(loadMessages);
  }, [tab, messages, loadMessages]);

  const canReply = state?.state === 'sent' || state?.state === 'replied';

  /** One reply (the first, or a further one), with an optional 3D annotation. Throws when it was not sent. */
  const send = async (words: string, annotation?: Annotation): Promise<void> => {
    if (!state || !canReply || !words.trim()) throw new Error('not sendable');
    setSending(true); setProblem(null);
    try {
      if (state.state === 'sent') {
        await replySent(api, id, words.trim(), annotation);
      } else {
        // a further reply says which patient message it answers: the doctor must have read the conversation first
        if (messages === null) {
          await loadMessages();
          setProblem('uxWorkspace.readFirst');
          setTab('chat');
          throw READ_FIRST;
        }
        await followUpSent(api, id, words.trim(), lastSeenPatientMessage(messages), annotation);
      }
      setUnsent(null);
      await Promise.all([loadState(), loadMessages()]);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'STALE_THREAD') {
        setProblem('uxWorkspace.stale');
        await loadMessages();
      } else if (e !== READ_FIRST) {
        const p = replyProblem(e);
        setProblem(p);
        if (p === 'sentCases.replyFailed') setUnsent(words.trim());
        if (p === 'sentCases.escalatedNow' || p === 'sentCases.already' || (e instanceof ApiError && e.code === 'NO_FIRST_REPLY')) void loadState();
      }
      throw e;
    } finally { setSending(false); }
  };
  const sendText = async (again?: string) => {
    const words = (again ?? text).trim();
    if (!words || sending) return;
    try { await send(words); setText(''); } catch { /* shown as a problem or a "Not sent" bubble */ }
  };

  const title = name?.trim() || t('uxWorkspace.sentTitle');
  const area = region ? t(`care.area.${region}` as TKey) : '';
  // the care level the gate returned, once the doctor opened the report; an escalated case is a red flag; otherwise not recorded
  const verdict: Verdict | null = report?.gate.verdict ?? (state?.state === 'escalated' ? 'RED_FLAG' : null);
  const level: Level | null = report?.gate.level ?? null;
  const open = () => openCase(id, name ?? null);
  // the doctor-only SOAP card is built from the loaded report; the reply box stays empty
  const loadAi = useCallback(() => threadsApi.aiSoap(api, id), [api, id]);
  const soapCard = useMemo(() => (report ? buildSoapCard({ region: report.region ?? region ?? null, facts: report.facts ?? null,
    verdict, level, narrowing: report.narrowing ?? null, topCondition: report.differential?.[0]?.condition ?? null }, t) : null), [report, region, verdict, level, t]);
  const items = messageItems(messages ?? [], t, t('doctorThreads.aiLabel'));

  const headerExtra = state ? (
    <AppText variant="secondary" color={state.state === 'escalated' ? colors.dangerDark : colors.muted}>{t(STATE_LABEL[state.state])}</AppText>
  ) : null;

  const clinical = (
    <ClinicalScroll onReply={() => setTab('chat')}>
      <HeroCard verdict={verdict} level={level} report={report ?? null} loading={wantCards && !report && !reportError}
        onLoad={() => setWantCards(true)} onOpenReport={open} />
      {reportError ? <RetryBanner message={t('doctorReport.error')} onRetry={retryReport} /> : null}
      {report ? (
        <AssessmentPanel report={report} expandable height={260}
          annotate={canReply ? { onSend: (annotation, note) => send(note, annotation) } : undefined} />
      ) : null}
      {report ? <FactsCard report={report} api={api} id={id} verdict={verdict} level={level} showRules={false} showAudit={false} /> : null}
      {report?.differential.length ? <DifferentialCard items={report.differential} evidence={report.evidence} region={report.region} /> : null}
      {state?.state === 'sent' || state?.state === 'replied' ? <SoapCard card={soapCard} canSend={canReply} onApprove={(words) => send(words)} onSent={() => setTab('chat')} selfCareSnippets={verdict === 'SAFE'} loadAi={loadAi} /> : null}
      <AuditCard api={api} id={id} />
      <View style={styles.gap}>
        <CaseAssignment api={api} intakeId={id} />
        {canReply ? <FollowUpChips api={api} intakeId={id} /> : null}
        <CheckInsPanel api={api} intakeId={id} />
        {state?.state === 'escalated' ? <Button variant="outline" label={t('sentCases.openThread')} onPress={() => openThread(id)} /> : null}
      </View>
    </ClinicalScroll>
  );

  const chat = (
    <>
      <ContextStrip region={report?.region ?? region ?? null} verdict={verdict} level={level} structures={topStructures(report)} onOpenClinical={() => setTab('clinical')} />
      {chatFailed ? <RetryBanner message={t('uxWorkspace.chatFailed')} onRetry={() => { void loadMessages(); }} /> : null}
      {messages !== null && messages.length === 0 && !unsent ? <AppText variant="secondary" color={colors.muted}>{t('uxWorkspace.noMessages')}</AppText> : null}
      <MessageList items={items}
        footer={unsent ? <UnsentBubble text={unsent} sending={sending} onRetry={() => void sendText(unsent)} /> : null} />
      {state?.state === 'escalated' ? <Button variant="outline" label={t('sentCases.openThread')} onPress={() => openThread(id)} /> : null}
      <Composer value={text} onChange={setText} onSend={() => void sendText()} busy={sending}
        sendLabel={t(sending ? 'care.sending' : 'sentCases.reply')} inputLabel={t('uxWorkspace.replyLabel')} placeholder={t('doctorFixes.soapMessagePlaceholder')}
        offReason={canReply && messages !== null ? null : t(state?.state === 'escalated' ? 'sentCases.stateEscalated' : 'uxWorkspace.composerOff')} />
    </>
  );

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <WorkspaceHeader title={title} subtitle={area || undefined} verdict={verdict} level={level}
        sync={stateFailed ? null : busy ? 'syncing' : 'synced'} onBack={onBack} extra={headerExtra} tab={tab} onTab={setTab} />
      {stateFailed ? <RetryBanner message={t('uxWorkspace.stateFailed')} onRetry={() => { void loadState(); }} /> : null}
      {problem ? (
        <View style={styles.gap}>
          <Problem text={t(problem)} />
          {problem === 'sentCases.escalatedNow' || problem === 'sentCases.already'
            ? <Button variant="outline" label={t('doctorThreads.refresh')} onPress={() => { setProblem(null); void loadState(); }} /> : null}
        </View>
      ) : null}
      {tab === 'clinical' ? clinical : chat}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: spacing.sm },
});

/** Open a sent case in the workspace. The name and region travel with the route (the list already had them). */
export const openSentCase = (intakeId: string, name?: string | null, region?: string | null) => {
  const q = [name ? `name=${encodeURIComponent(name)}` : '', region ? `region=${encodeURIComponent(region)}` : ''].filter(Boolean).join('&');
  router.push(`/doctor/sent/${encodeURIComponent(intakeId)}${q ? `?${q}` : ''}` as never);
};
