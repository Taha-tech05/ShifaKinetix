import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { t } from '../i18n';
import type { TKey } from '../i18n';
import { AssessmentPanel } from './AssessmentPanel';
import { Composer, MessageList, UnsentBubble } from './ChatParts';
import { AuditCard, DifferentialCard, FactsCard, HeroCard } from './ClinicalCards';
import { ClinicalScroll, ContextStrip, messageItems, topStructures, useCaseReport, WorkspaceHeader } from './CaseWorkspace';
import type { WorkspaceTab } from './CaseWorkspace';
import { openCase } from './DoctorPage';
import { DoctorReportContent } from '../reports/DoctorReportScreen';
import type { DoctorReportAccess } from '../reports/doctorReport';
import { Problem } from '../server/ServerScreen';
import { useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import { MIN_TAP, spacing } from '../theme';
import { Chip } from '../ui/Chip';
import { GlassCard } from '../ui/GlassCard';
import { OfflineBanner, RetryBanner } from '../ui/feedback';
import { SkeletonLines } from '../ui/motion';
import { useTheme } from '../ui/ThemeProvider';
import { CaseAssignment } from './CaseAssignment';
import { CheckInsPanel } from './CheckInsPanel';
import { FollowUpChips } from './FollowUpChips';
import { approvalState, isFixedDraft, recordDraftCheck } from './draftChecks';
import { NoConversationError, threadsApi } from './threadsApi';
import type { Draft, ThreadDetailData, ThreadStatus } from './threadsApi';
import { buildSoapCard } from './soapDraft';
import { SoapCard } from './SoapCard';
import type { Level, Verdict } from '../gate/evaluate';
import type { Annotation } from '../chat/annotation';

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

/** "Question?: Answer" as its two parts (split at the last ": "), or null when the line is not in that form. Presentation only. */
export function splitQA(line: string): { q: string; a: string } | null {
  const at = line.lastIndexOf(': ');
  if (at <= 0 || at + 2 >= line.length) return null;
  return { q: line.slice(0, at).trim(), a: line.slice(at + 2).trim() };
}

/** One SOAP line: the section letter, then either the question (secondary) over its answer (bold), or the line as it is. */
function SoapRow({ letter, text, qa = false }: { letter: string; text: string; qa?: boolean }) {
  const { colors } = useTheme();
  const parts = qa ? splitQA(text) : null;
  return (
    <View style={styles.soapRow} accessible accessibilityLabel={parts ? `${letter}. ${parts.q}: ${parts.a}` : `${letter}. ${text}`}>
      <View style={[styles.soapLetter, { backgroundColor: colors.accentTint }]}>
        <AppText variant="secondary" color={colors.accentText} style={styles.bold}>{letter}</AppText>
      </View>
      {parts ? (
        <View style={styles.soapBody}>
          <AppText variant="secondary" color={colors.muted}>{parts.q}</AppText>
          <AppText variant="bodyStrong" color={colors.text}>{parts.a}</AppText>
        </View>
      ) : <AppText color={colors.text} style={styles.soapBody}>{text}</AppText>}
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
      {words.map((w, i) => <SoapRow key={`w${i}`} letter="S" text={w} />)}
      {draft.soap.objective.map((o, i) => <SoapRow key={`o${i}`} letter="O" text={o} qa />)}
      {typeof a.gateVerdict === 'string' ? <SoapRow letter="A" text={`${a.gateVerdict}${typeof a.level === 'string' ? ` (${a.level})` : ''}`} /> : null}
      {a.note ? <SoapRow letter="A" text={a.note} /> : null}
      {draft.soap.plan.map((p, i) => <SoapRow key={`p${i}`} letter="P" text={p} />)}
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
 * One escalated conversation for the doctor, as a two-tab case workspace: Clinical Review & 3D (the cards, the draft and its approval)
 * and Patient Chat (the messages, the draft reply card and the message box). Nothing is sent without the doctor: Use draft only fills
 * the box, Send saves the words as the next draft, they are checked, and only then is approval asked. The report is requested only
 * when the doctor asks for it. Receives a connection the SERVER confirmed as a doctor.
 */
export function ThreadDetail({ api, id, onBack }: { api: ApiClient; id: string; onBack?: () => void }) {
  const { colors } = useTheme();
  const tr = useT();
  const [data, setData] = useState<ThreadDetailData | null>(null);
  const [error, setError] = useState('');
  // the case exists but has no conversation yet (the server keeps none until the patient chats): an empty state, not an error
  const [none, setNone] = useState(false);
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
  const [tab, setTab] = useState<WorkspaceTab>('clinical');
  const [draftOpen, setDraftOpen] = useState(true);
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [wantCards, setWantCards] = useState(false);
  // a reply that did not reach the server, kept so the doctor can tap it to send the same words again
  const [unsent, setUnsent] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const ticket = useRef(0);
  const { report, error: reportError, retry: retryReport } = useCaseReport(api, id, wantCards);

  const load = useCallback(async (mark = true) => {
    const mine = ++ticket.current;
    if (mark) setBusy(true);
    try {
      const d = await threadsApi.detail(api, id);
      if (mine !== ticket.current) return;
      setData(d); setError(''); setNone(false);
    } catch (e) {
      if (mine !== ticket.current) return;
      if (e instanceof NoConversationError) { setNone(true); setError(''); return; }
      setNone(false);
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
  /** The plain care summary from the SOAP card: saved as the reply text, checked by the server's filter, then approved. Throws if it fails. */
  const approveSummary = async (words: string) => {
    if (!draft) throw new Error('no draft');
    setError(''); setNotice('');
    try {
      const res = await threadsApi.saveEdit(api, id, { baseVersion: draft.version, replyText: words });
      recordDraftCheck(id, res.draft.version, res.warnings);
      if (res.warnings.length > 0) { setWarnings(res.warnings); throw new Error('flagged'); }
      await threadsApi.approve(api, id, res.draft.version);
      setConfirming(false); setWarnings([]); setNotice(t('doctorThreads.approvedDone'));
    } catch (e) {
      if (!(e instanceof Error && e.message === 'flagged')) setError(e instanceof Error ? e.message : t('doctorThreads.errorTitle'));
      throw e;
    } finally {
      await load(false);
    }
  };
  const approve = () => draft && canApprove && act(async () => {
    await threadsApi.approve(api, id, draft.version);
    setConfirming(false); setWarnings([]); setNotice(t('doctorThreads.approvedDone'));
  });
  /**
   * "Annotate & Send to Patient" on a thread (Taha's decision, 2026-12-05): the doctor's Send in the annotate bar is the explicit
   * approval. The note becomes the draft's reply text (a new version; SOAP unchanged), then that version is approved with the pins.
   * A flagged note (drug, dose, ...) is not approved: the warnings are shown and the bar offers Retry. Failures re-throw so the bar
   * keeps the pins and note.
   */
  const sendAnnotation = async (annotation: Annotation, words: string) => {
    if (!draft) throw new Error('no draft');
    setError(''); setNotice('');
    try {
      const res = await threadsApi.saveEdit(api, id, { baseVersion: draft.version, replyText: words });
      recordDraftCheck(id, res.draft.version, res.warnings);
      if (res.warnings.length > 0) { setWarnings(res.warnings); throw new Error('flagged'); }
      await threadsApi.approve(api, id, res.draft.version, annotation);
      setConfirming(false); setWarnings([]); setNotice(t('doctorThreads.approvedDone'));
    } catch (e) {
      if (!(e instanceof Error && e.message === 'flagged')) setError(e instanceof Error ? e.message : t('doctorThreads.errorTitle'));
      throw e;
    } finally {
      await load(false);
    }
  };

  // what the thread recorded when it escalated; the report's own gate result replaces it once the doctor has opened the report
  const esc = data?.thread.escalation ?? null;
  const verdict = esc && (VERDICTS as string[]).includes(esc.verdict) ? (esc.verdict as Verdict) : null;
  const level = esc && (LEVELS as string[]).includes(esc.level) ? (esc.level as Level) : null;
  // the doctor-only SOAP card is built from what is loaded; the reply box stays empty. Without the report there is no card text yet.
  const cardDifferential = report?.differential?.length ? report.differential : data?.differential ?? [];
  const loadAi = useCallback(() => threadsApi.aiSoap(api, id), [api, id]);
  const soapCard = useMemo(() => (report ? buildSoapCard({ region: report.region ?? null, facts: report.facts ?? null,
    verdict: report.gate.verdict ?? verdict, level: report.gate.level ?? level, narrowing: report.narrowing ?? null,
    topCondition: cardDifferential[0]?.condition ?? null }, tr) : null), [report, verdict, level, tr, cardDifferential]);

  if (!data) {
    return (
      <View style={{ gap: spacing.md }}>
        {onBack ? <Chip label={t('common.back')} icon="chevron-back" onPress={onBack} /> : null}
        {busy && !error && !none ? <><SkeletonLines /><AppText accessibilityRole="alert" color={colors.muted}>{t('doctorThreads.loading')}</AppText></> : null}
        {none ? (
          <GlassCard airy padding={14} style={styles.draftCard}>
            <View style={styles.headTop}>
              <Ionicons name="chatbubbles-outline" size={22} color={colors.muted} />
              <AppText variant="bodyStrong" color={colors.text} accessibilityRole="header" style={styles.grow}>{tr('doctorFixes.noConversationTitle')}</AppText>
            </View>
            <AppText color={colors.muted}>{tr('doctorFixes.noConversationBody')}</AppText>
            <Button variant="outline" icon="refresh-outline" label={t('doctorThreads.reload')} onPress={() => void load()} />
          </GlassCard>
        ) : null}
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
  // the plain reason is the gate's own text for the first rule it fired; until the report is open, the chip says what the escalation recorded
  const reason = report?.gate.firedRules[0]?.reason ?? (esc ? `${esc.verdict} · ${esc.level}` : null);
  const items = messageItems(data.messages, tr, t('doctorThreads.aiLabel'));
  const showDraft = !!draft && !editing && dismissed !== draft.version;
  const aiSource = draftSourceKey(draft) === 'doctorThreads.aiLabel';
  const open = () => openCase(id, name);
  // the report's own differential once it is loaded (it may carry scores and evidence), else the thread's; always the server's order
  const differential = report?.differential?.length ? report.differential : data.differential ?? [];
  const area = report?.region ? t(`care.area.${report.region}` as TKey) : '';

  // the safety line of the header: status and why it escalated, in view on both tabs
  const headerExtra = (
    <View style={styles.headTop}>
      <AppText variant="secondary" color={colors.muted}>{t(STATUS_LABEL[thread.status])}</AppText>
      {reason ? (
        <View accessible accessibilityLabel={t('doctorUi.escalatedReason', { reason })} style={[styles.reason, { backgroundColor: colors.cautionTint, borderColor: colors.cautionBase }]}>
          <AppText variant="secondary" color={colors.caution} numberOfLines={2}>{t('doctorUi.escalatedReason', { reason })}</AppText>
        </View>
      ) : null}
    </View>
  );

  // warnings, the confirm step and why approval is blocked: drawn in whichever tab is open (only one is mounted)
  const approval = (
    <>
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
    </>
  );

  const clinical = (
    <ClinicalScroll onReply={() => setTab('chat')}>
      <HeroCard verdict={verdict} level={level} report={report ?? null} loading={wantCards && !report && !reportError}
        onLoad={() => setWantCards(true)} onOpenReport={open} />
      {reportError ? <RetryBanner message={t('doctorReport.error')} onRetry={retryReport} /> : null}
      {report ? (
        <AssessmentPanel report={report} expandable height={260}
          annotate={escalated && draft && !editing ? { onSend: sendAnnotation } : undefined} />
      ) : null}
      {report && escalated && draft && !editing
        ? <AppText variant="secondary" color={colors.muted} testID="annotate-thread-note">{t('uxAnnotate2.threadNote')}</AppText> : null}
      {report ? <FactsCard report={report} api={api} id={id} verdict={verdict} level={level} showRules={false} showAudit={false} /> : null}
      {differential.length ? <DifferentialCard items={differential} evidence={report?.evidence} region={report?.region} /> : null}
      <AuditCard api={api} id={id} />
      <View style={styles.draftCard}>
        <CaseAssignment api={api} intakeId={id} />
        {thread.status === 'doctor_replied' ? <FollowUpChips api={api} intakeId={id} /> : null}
        <CheckInsPanel api={api} intakeId={id} />
      </View>
      <SoapCard card={soapCard} alreadyApproved={draft?.status === 'approved'} canSend={escalated && !!draft && !editing}
        onApprove={approveSummary} onSent={() => setTab('chat')}
        loadAi={loadAi}
        selfCareSnippets={(report?.gate.verdict ?? verdict) === 'SAFE'} />
      <GlassCard airy padding={14} style={styles.draftCard}>
        <AppText variant="bodyStrong" color={colors.text} accessibilityRole="header">{t('doctorThreads.draftTitle')}</AppText>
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
        {approval}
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
    </ClinicalScroll>
  );

  const chat = (
    <>
      <ContextStrip region={report?.region ?? null} verdict={verdict} level={level} structures={topStructures(report)} onOpenClinical={() => setTab('clinical')} />
      <MessageList items={items}
        footer={unsent ? <UnsentBubble text={unsent} sending={sending} onRetry={() => void sendMessage(unsent)} /> : null} />
      {approval}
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
        sendLabel={t('doctorThreads.composerSend')} inputLabel={t('doctorThreads.composerLabel')} placeholder={tr('doctorFixes.soapMessagePlaceholder')}
        offReason={escalated && draft && !editing ? null : t('doctorThreads.composerOff')} />
    </>
  );

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <OfflineBanner />
      <WorkspaceHeader title={name} subtitle={area || undefined} verdict={verdict} level={level} sync={error ? null : busy ? 'syncing' : 'synced'}
        onBack={onBack} extra={headerExtra} tab={tab} onTab={setTab} />
      {error ? (
        <View style={{ gap: spacing.sm }}>
          <Problem text={error} />
          <Button variant="outline" icon="refresh-outline" label={t('doctorThreads.reload')} onPress={() => void reload()} />
        </View>
      ) : null}
      {notice ? <AppText accessibilityRole="alert" color={colors.accentText}>{notice}</AppText> : null}
      {tab === 'clinical' ? clinical : chat}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flex: 1 },
  headTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  reason: { flexShrink: 1, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 },
  draftCard: { gap: spacing.sm },
  input: { minHeight: MIN_TAP, borderWidth: 1, borderRadius: 12, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: 16, textAlignVertical: 'top' },
  warn: { borderWidth: 1, borderRadius: 12, padding: spacing.md, gap: spacing.sm },
  bold: { fontWeight: '700' },
  soapRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  soapLetter: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  soapBody: { flex: 1, gap: 2 },
});
