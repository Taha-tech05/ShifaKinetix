import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { t } from '../i18n';
import type { TKey } from '../i18n';
import { AssessmentPanel } from './AssessmentPanel';
import { CareBadge } from './CareBadge';
import { Composer, MessageList, UnsentBubble } from './ChatParts';
import { DifferentialCard, FactsCard } from './ClinicalCards';
import type { ChatItem } from './ChatParts';
import { openCase } from './DoctorPage';
import { DoctorReportContent } from '../reports/DoctorReportScreen';
import type { DoctorReport, DoctorReportAccess } from '../reports/doctorReport';
import { Problem } from '../server/ServerScreen';
import type { ApiClient } from '../storage/apiClient';
import { MIN_TAP, spacing } from '../theme';
import { Chip } from '../ui/Chip';
import { GlassCard } from '../ui/GlassCard';
import { OfflineBanner, RetryBanner, SyncBadge } from '../ui/feedback';
import { SkeletonLines } from '../ui/motion';
import { useTheme } from '../ui/ThemeProvider';
import { CaseAssignment } from './CaseAssignment';
import { CheckInsPanel } from './CheckInsPanel';
import { FollowUpChips } from './FollowUpChips';
import { approvalState, isFixedDraft, recordDraftCheck } from './draftChecks';
import { threadsApi } from './threadsApi';
import type { Draft, ThreadDetailData, ThreadMessage, ThreadStatus } from './threadsApi';
import type { Level, Verdict } from '../gate/evaluate';

const ROLE_LABEL: Record<ThreadMessage['role'], TKey> = { patient: 'doctorThreads.rolePatient', assistant: 'doctorThreads.roleAssistant', doctor: 'doctorThreads.roleDoctor' };
const STATUS_LABEL: Record<ThreadStatus, TKey> = { open: 'doctorThreads.statusOpen', escalated: 'doctorThreads.statusEscalated', doctor_replied: 'doctorThreads.statusReplied' };
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const VERDICTS: Verdict[] = ['RED_FLAG', 'SAFE', 'CLARIFY'];
const LEVELS: Level[] = ['EMERGENCY', 'URGENT', 'SOON', 'ROUTINE'];

function Field({ label, value, onChange, multiline = true }: { label: string; value: string; onChange: (v: string) => void; multiline?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="secondary" color={colors.muted}>{label}</AppText>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} multiline={multiline} placeholderTextColor={colors.muted}
        style={[styles.input, { color: colors.text, borderColor: colors.lineStrong, backgroundColor: colors.surface }]} />
    </View>
  );
}

function DraftView({ draft }: { draft: Draft }) {
  const { colors } = useTheme();
  const a = draft.soap.assessment;
  const words = draft.soap.subjective?.patientWords ?? [];
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="bodyStrong" color={colors.text}>{t('doctorThreads.versionLine', { n: draft.version, status: draft.status })}</AppText>
      {words.map((w, i) => <AppText key={`w${i}`} color={colors.text}>{`S: ${w}`}</AppText>)}
      {draft.soap.objective.map((o, i) => <AppText key={`o${i}`} color={colors.text}>{`O: ${o}`}</AppText>)}
      {typeof a.gateVerdict === 'string' ? <AppText color={colors.text}>{`A: ${a.gateVerdict}${typeof a.level === 'string' ? ` (${a.level})` : ''}`}</AppText> : null}
      {a.note ? <AppText color={colors.text}>{`A: ${a.note}`}</AppText> : null}
      {draft.soap.plan.map((p, i) => <AppText key={`p${i}`} color={colors.text}>{`P: ${p}`}</AppText>)}
      <AppText variant="secondary" color={colors.muted}>{t('doctorThreads.replyLabel')}</AppText>
      <AppText color={colors.text}>{draft.replyText}</AppText>
    </View>
  );
}

/** The assessment's own doctor report, requested only when the doctor opens it (each view is recorded by the server). */
export function CaseReport({ api, id }: { api: ApiClient; id: string }) {
  const [open, setOpen] = useState(false);
  const access = useMemo<DoctorReportAccess>(() => ({ role: 'doctor', load: () => api.doctorReport(id) }), [api, id]);
  return (
    <View style={{ gap: spacing.sm }}>
      <Button variant="outline" icon="document-text-outline" label={t(open ? 'doctorThreads.hideReport' : 'doctorThreads.showReport')} onPress={() => setOpen((o) => !o)} />
      {open ? <DoctorReportContent access={access} /> : null}
    </View>
  );
}

/** What the draft is, said truthfully: the server builds it by code from fixed text; anything else is labelled as AI. */
function draftSourceKey(draft: Draft | null): TKey {
  if (draft && draft.soap.generatedBy === 'code') return isFixedDraft(draft) ? 'doctorThreads.fixedLabel' : 'doctorThreads.editedLabel';
  return 'doctorThreads.aiLabel';
}

/**
 * The report of one case, fetched only when the doctor asks for it: the Assessment view, the 3D View pill, or "Show the assessment
 * cards" (the server records each doctor view). `retry` asks again after a failure.
 */
function useReport(api: ApiClient, id: string, enabled: boolean) {
  const [state, setState] = useState<{ report?: DoctorReport; error?: boolean }>({});
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    api.doctorReport(id).then((report) => { if (active) setState({ report }); }).catch(() => { if (active) setState({ error: true }); });
    return () => { active = false; };
  }, [api, id, enabled, nonce]);
  const retry = useCallback(() => { setState((s) => ({ report: s.report })); setNonce((n) => n + 1); }, []);
  return { ...state, retry };
}

/**
 * One conversation for the doctor, as a chat: header, Chat | Assessment, the messages, the draft reply card and the message box.
 * Nothing is sent without the doctor: Use draft only fills the box, Send saves the words as the next draft, they are checked, and
 * only then is approval asked. Receives a connection the SERVER confirmed as a doctor.
 */
export function ThreadDetail({ api, id }: { api: ApiClient; id: string }) {
  const { colors } = useTheme();
  const [data, setData] = useState<ThreadDetailData | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(true);
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reply, setReply] = useState('');
  const [message, setMessage] = useState('');
  const [objective, setObjective] = useState('');
  const [plan, setPlan] = useState('');
  const [note, setNote] = useState('');
  const [view, setView] = useState<'chat' | 'assessment'>('chat');
  const [draftOpen, setDraftOpen] = useState(true);
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [wantCards, setWantCards] = useState(false);
  // a reply that did not reach the server, kept so the doctor can tap it to send the same words again
  const [unsent, setUnsent] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const ticket = useRef(0);
  const { report, error: reportError, retry: retryReport } = useReport(api, id, view === 'assessment' || wantCards);

  const load = useCallback(async (mark = true) => {
    const mine = ++ticket.current;
    if (mark) setBusy(true);
    try {
      const d = await threadsApi.detail(api, id);
      if (mine !== ticket.current) return;
      setData(d); setError('');
    } catch (e) {
      if (mine !== ticket.current) return;
      setError(e instanceof Error ? e.message : t('doctorThreads.errorTitle'));
    } finally { if (mine === ticket.current) setBusy(false); }
  }, [api, id]);
  useEffect(() => { const tk = ticket; void Promise.resolve().then(() => load(false)); return () => { tk.current++; }; }, [load]);

  const draft = data?.latestDraft ?? null;
  const reload = async () => { setEditing(false); setConfirming(false); setNotice(''); setWarnings([]); await load(); };
  const act = async (fn: () => Promise<void>): Promise<boolean> => {
    setBusy(true); setError(''); setNotice('');
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : t('doctorThreads.errorTitle')); setBusy(false); return false; }
    await load();
    return true;
  };
  const generate = () => act(async () => { await threadsApi.generateDraft(api, id); setWarnings([]); setEditing(false); setConfirming(false); setDismissed(null); setNotice(t('doctorThreads.draftMade')); });
  const startEdit = () => {
    if (!draft) return;
    setReply(draft.replyText); setObjective(draft.soap.objective.join('\n')); setPlan(draft.soap.plan.join('\n')); setNote(draft.soap.assessment.note ?? '');
    setEditing(true); setConfirming(false); setWarnings([]);
  };
  const save = () => draft && act(async () => {
    const soap = { ...draft.soap, objective: lines(objective), plan: lines(plan), assessment: { ...draft.soap.assessment, ...(note.trim() || draft.soap.assessment.note !== undefined ? { note: note.trim() } : {}) } };
    const res = await threadsApi.saveEdit(api, id, { baseVersion: draft.version, soap, replyText: reply });
    recordDraftCheck(id, res.draft.version, res.warnings);
    setWarnings(res.warnings); setEditing(false); setNotice(t('doctorThreads.saved'));
  });
  const sendMessage = async (again?: string) => {
    const words = (again ?? message).trim();
    if (!draft || !escalated || editing || !words) return;
    setConfirming(false); setWarnings([]); setSending(true);
    const ok = await act(async () => {
      const res = await threadsApi.saveEdit(api, id, { baseVersion: draft.version, replyText: words });
      recordDraftCheck(id, res.draft.version, res.warnings);
      setWarnings(res.warnings); setMessage('');
      setNotice(t('doctorThreads.saved'));
      setConfirming(res.warnings.length === 0); // never sent without the doctor's confirmation, and never while flagged
    });
    setSending(false);
    // a failed send stays in the chat as "Not sent. Tap to retry" with the same words (the box keeps them too, for editing)
    setUnsent(ok ? null : words);
  };
  const approve = () => draft && canApprove && act(async () => {
    await threadsApi.approve(api, id, draft.version);
    setConfirming(false); setWarnings([]); setNotice(t('doctorThreads.approvedDone'));
  });

  if (!data) {
    return (
      <View style={{ gap: spacing.md }}>
        {busy && !error ? <><SkeletonLines /><AppText accessibilityRole="alert" color={colors.muted}>{t('doctorThreads.loading')}</AppText></> : null}
        {error ? <><Problem text={`${t('doctorThreads.errorTitle')}. ${error}`} /><Button variant="outline" label={t('doctorThreads.retry')} onPress={() => void load()} /></> : null}
      </View>
    );
  }
  const { thread } = data;
  const name = thread.patientName?.trim() || t('doctorThreads.patientFallback', { id: thread.patientId });
  const escalated = thread.status === 'escalated';
  const approvable = !!draft && draft.status !== 'approved' && !editing && escalated;
  const check = draft ? approvalState(id, draft) : 'unchecked';
  const canApprove = approvable && check === 'ok';
  const esc = thread.escalation;
  const verdict = esc && (VERDICTS as string[]).includes(esc.verdict) ? (esc.verdict as Verdict) : null;
  const level = esc && (LEVELS as string[]).includes(esc.level) ? (esc.level as Level) : null;
  // the plain reason is the gate's own text for the first rule it fired; until the report is open, the chip says what the escalation recorded
  const reason = report?.gate.firedRules[0]?.reason ?? (esc ? `${esc.verdict} · ${esc.level}` : null);
  const items: ChatItem[] = data.messages.map((m) => ({
    id: String(m.id), side: m.role === 'doctor' ? 'doctor' : 'other', author: t(ROLE_LABEL[m.role]), text: m.text, at: m.at,
    ...(m.role === 'assistant' ? { note: t('doctorThreads.aiLabel') } : {}),
  }));
  const showDraft = !!draft && !editing && dismissed !== draft.version;
  const aiSource = draftSourceKey(draft) === 'doctorThreads.aiLabel';
  const open = () => { openCase(id, name); router.push('/server/doctor/report' as never); };
  // Card C: the report's own differential once it is loaded (it may carry scores and evidence), else the thread's; always the server's order
  const differential = report?.differential?.length ? report.differential : data.differential ?? [];
  // Cards A and B, from the doctor report
  const reportCards = report ? (
    <View style={styles.cards}>
      <AssessmentPanel report={report} expandable />
      <FactsCard report={report} api={api} id={id} verdict={verdict} level={level} />
    </View>
  ) : reportError ? (
    <RetryBanner message={t('doctorReport.error')} onRetry={retryReport} />
  ) : null;
  const reportLoading = (
    <GlassCard padding={14} style={styles.draftCard}>
      <SkeletonLines label={t('ux.reportSyncing')} />
      <AppText variant="secondary" color={colors.muted}>{t('ux.reportSyncing')}</AppText>
    </GlassCard>
  );
  // the clinical cards at the top of the chat stream; the report is fetched only after the doctor asks (it is a recorded view)
  const chatCards = (
    <View style={styles.cards}>
      {reportCards ?? (wantCards ? reportLoading : (
        <GlassCard padding={14} style={styles.draftCard}>
          <AppText variant="secondary" color={colors.muted}>{t('uxDoctor.loadCardsNote')}</AppText>
          <Chip label={t('uxDoctor.loadCards')} icon="albums-outline" emphasis="primary" onPress={() => setWantCards(true)} />
        </GlassCard>
      ))}
      {differential.length ? <DifferentialCard items={differential} evidence={report?.evidence} /> : null}
    </View>
  );

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <View style={[styles.head, { borderBottomColor: colors.line }]}>
        <View style={styles.headTop}>
          <AppText variant="h3" numberOfLines={1} style={styles.grow} accessibilityRole="header">{name}</AppText>
          <CareBadge verdict={verdict} level={level} small />
        </View>
        <View style={styles.headTop}>
          {!error ? <SyncBadge state={busy ? 'syncing' : 'synced'} /> : null}
          <Chip label={t('ux.view3d')} icon="body-outline" compact onPress={() => setView('assessment')} />
          <Chip label={t('ux.fullReport')} icon="document-text-outline" compact onPress={open} />
        </View>
        <View style={styles.headTop}>
          <AppText variant="secondary" color={colors.muted}>{t(STATUS_LABEL[thread.status])}</AppText>
          {reason ? (
            <View accessible accessibilityLabel={t('doctorUi.escalatedReason', { reason })} style={[styles.reason, { backgroundColor: colors.cautionTint, borderColor: colors.cautionBase }]}>
              <AppText variant="secondary" color={colors.caution} numberOfLines={2}>{t('doctorUi.escalatedReason', { reason })}</AppText>
            </View>
          ) : null}
        </View>
        <View style={styles.headTop} accessibilityRole="tablist">
          <Chip label={t('doctorUi.tabChat')} icon="chatbubbles-outline" selected={view === 'chat'} onPress={() => setView('chat')} />
          <Chip label={t('doctorUi.tabAssessment')} icon="body-outline" selected={view === 'assessment'} onPress={() => setView('assessment')} />
        </View>
      </View>
      {error ? (
        <View style={{ gap: spacing.sm }}>
          <Problem text={error} />
          <Button variant="outline" icon="refresh-outline" label={t('doctorThreads.reload')} onPress={() => void reload()} />
        </View>
      ) : null}
      {notice ? <AppText accessibilityRole="alert" color={colors.accentText}>{notice}</AppText> : null}
      <CaseAssignment api={api} intakeId={id} />
      {thread.status === 'doctor_replied' ? <FollowUpChips api={api} intakeId={id} /> : null}
      <CheckInsPanel api={api} intakeId={id} />
      {warnings.length ? (
        <View accessibilityRole="alert" style={[styles.warn, { backgroundColor: colors.cautionTint, borderColor: colors.cautionBase }]}>
          <AppText variant="bodyStrong" color={colors.caution}>{t('doctorThreads.warningsTitle')}</AppText>
          {warnings.map((w, i) => <AppText key={i} color={colors.caution}>{w}</AppText>)}
        </View>
      ) : null}

      {confirming && draft && canApprove ? (
        <View accessibilityRole="alert" style={[styles.warn, { borderColor: colors.accent, backgroundColor: colors.accentTint }]}>
          <AppText variant="bodyStrong" color={colors.text}>{t('doctorThreads.confirmTitle')}</AppText>
          <AppText color={colors.muted}>{t('doctorThreads.confirmBody')}</AppText>
          <AppText accessibilityLabel={draft.replyText} color={colors.text}>{draft.replyText}</AppText>
          <Button label={t('doctorThreads.confirmYes')} disabled={busy} onPress={() => void approve()} />
          <Button variant="outline" label={t('doctorThreads.cancel')} onPress={() => setConfirming(false)} />
        </View>
      ) : null}
      {approvable && !canApprove && !confirming ? (
        <AppText accessibilityRole="alert" color={colors.caution}>{t(check === 'flagged' ? 'doctorThreads.approveFlagged' : 'doctorThreads.approveUnchecked')}</AppText>
      ) : null}


      {view === 'chat' ? (
        <>
          <MessageList items={items} header={chatCards}
            footer={unsent ? <UnsentBubble text={unsent} sending={sending} onRetry={() => void sendMessage(unsent)} /> : null} />

          {showDraft && draft ? (
            <GlassCard airy padding={12} style={styles.draftCard}>
              <View style={styles.headTop}>
                <AppText variant="bodyStrong" color={colors.ai} style={styles.grow} accessibilityRole="header">
                  {t(aiSource ? 'doctorUi.aiDraftTitle' : 'doctorUi.draftTitle')}
                </AppText>
                <Chip label={t(draftOpen ? 'doctorUi.collapse' : 'doctorUi.expand')} icon={draftOpen ? 'chevron-down' : 'chevron-up'} compact onPress={() => setDraftOpen((o) => !o)} />
              </View>
              {draftOpen ? (
                <>
                  <AppText variant="secondary" color={colors.ai}>{t(draftSourceKey(draft))}</AppText>
                  <AppText variant="secondary" color={colors.muted}>{t('doctorThreads.reviewLabel')}</AppText>
                  <AppText color={colors.text}>{draft.replyText}</AppText>
                  <View style={styles.headTop}>
                    <Chip label={t('doctorUi.useDraft')} icon="create-outline" emphasis="primary" onPress={() => setMessage(draft.replyText)} />
                    <Chip label={t('doctorUi.dismiss')} icon="close" onPress={() => setDismissed(draft.version)} />
                  </View>
                </>
              ) : null}
            </GlassCard>
          ) : null}
          {escalated && (!draft || dismissed === draft.version) ? (
            <Button variant="outline" label={t('doctorThreads.generate')} disabled={busy} onPress={() => void generate()} />
          ) : null}

          <Composer value={message} onChange={setMessage} onSend={() => void sendMessage()} busy={busy}
            sendLabel={t('doctorThreads.composerSend')} inputLabel={t('doctorThreads.composerLabel')}
            offReason={escalated && draft && !editing ? null : t('doctorThreads.composerOff')} />
        </>
      ) : (
        <ScrollView style={styles.fill} contentContainerStyle={styles.assess} showsVerticalScrollIndicator={false}>
          {reportCards}
          {!report && !reportError ? <><SkeletonLines /><AppText accessibilityRole="alert" color={colors.muted}>{t('doctorReport.loading')}</AppText></> : null}
          <Button variant="outline" icon="document-text-outline" label={t('doctorUi.openFullReport')} onPress={open} />

          {differential.length ? <DifferentialCard items={differential} evidence={report?.evidence} /> : null}

          <GlassCard airy padding={14} style={styles.draftCard}>
            <AppText variant="bodyStrong" color={colors.text}>{t('doctorThreads.draftTitle')}</AppText>
            <AppText variant="secondary" color={colors.ai}>{t(draftSourceKey(draft))}</AppText>
            <AppText variant="secondary" color={colors.muted}>{t('doctorThreads.reviewLabel')}</AppText>
            {draft && !editing ? <DraftView draft={draft} /> : null}
            {!draft ? <AppText color={colors.muted}>{t('doctorThreads.noDraft')}</AppText> : null}
            {editing && draft ? (
              <View style={{ gap: spacing.md }}>
                <Field label={t('doctorThreads.objectiveLabel')} value={objective} onChange={setObjective} />
                <Field label={t('doctorThreads.assessmentNote')} value={note} onChange={setNote} />
                <Field label={t('doctorThreads.planLabel')} value={plan} onChange={setPlan} />
                <Field label={t('doctorThreads.replyLabel')} value={reply} onChange={setReply} />
                <Button label={t('doctorThreads.save')} disabled={busy || !reply.trim()} onPress={() => void save()} />
                <Button variant="outline" label={t('doctorThreads.cancel')} onPress={() => setEditing(false)} />
              </View>
            ) : null}
            {!editing ? (
              <View style={{ gap: spacing.sm }}>
                {escalated ? <Button label={t('doctorThreads.generate')} disabled={busy} onPress={() => void generate()} /> : null}
                {draft && thread.status !== 'doctor_replied' ? <Button variant="outline" label={t('doctorThreads.edit')} disabled={busy} onPress={startEdit} /> : null}
                {approvable ? <Button variant="outline" label={t('doctorThreads.approve')} disabled={busy || !canApprove} onPress={() => setConfirming(true)} /> : null}
              </View>
            ) : null}
          </GlassCard>

          {data.draftHistory.length > 1 ? (
            <GlassCard airy padding={14}>
              <AppText variant="bodyStrong" color={colors.text}>{t('doctorThreads.versionsTitle')}</AppText>
              {data.draftHistory.filter((d) => d.version !== draft?.version).map((d) => (
                <View key={d.id} style={{ gap: 2 }}>
                  <AppText variant="secondary" color={colors.muted}>{t('doctorThreads.versionLine', { n: d.version, status: d.status })}</AppText>
                  <AppText color={colors.text}>{d.replyText}</AppText>
                </View>
              ))}
            </GlassCard>
          ) : null}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flex: 1 },
  // the header sits outside the scrolling messages, so the name and care level stay in view while scrolling
  head: { gap: spacing.sm, paddingBottom: spacing.sm, borderBottomWidth: 1 },
  cards: { gap: spacing.md, paddingBottom: spacing.sm },
  headTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  reason: { flexShrink: 1, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 },
  assess: { gap: spacing.md, paddingBottom: 24 },
  draftCard: { gap: spacing.sm },
  input: { minHeight: MIN_TAP, borderWidth: 1, borderRadius: 12, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: 16, textAlignVertical: 'top' },
  warn: { borderWidth: 1, borderRadius: 12, padding: spacing.md, gap: spacing.sm },
});
