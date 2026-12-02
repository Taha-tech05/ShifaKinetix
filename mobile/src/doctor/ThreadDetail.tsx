import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { AttachmentButtons } from '../chat/thread/AttachmentButtons';
import { ConversationView } from '../chat/thread/ConversationView';
import { ThreadComposer } from '../chat/thread/ThreadComposer';
import { t } from '../i18n';
import type { TKey } from '../i18n';
import { DoctorReportContent } from '../reports/DoctorReportScreen';
import type { DoctorReportAccess } from '../reports/doctorReport';
import { Problem } from '../server/ServerScreen';
import type { ApiClient } from '../storage/apiClient';
import { MIN_TAP, spacing } from '../theme';
import { useTheme } from '../ui/ThemeProvider';
import { CaseAssignment } from './CaseAssignment';
import { approvalState, isFixedDraft, recordDraftCheck } from './draftChecks';
import { threadsApi } from './threadsApi';
import type { Draft, ThreadDetailData, ThreadMessage, ThreadStatus } from './threadsApi';

const ROLE_LABEL: Record<ThreadMessage['role'], TKey> = { patient: 'doctorThreads.rolePatient', assistant: 'doctorThreads.roleAssistant', doctor: 'doctorThreads.roleDoctor' };
const STATUS_LABEL: Record<ThreadStatus, TKey> = { open: 'doctorThreads.statusOpen', escalated: 'doctorThreads.statusEscalated', doctor_replied: 'doctorThreads.statusReplied' };
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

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

/** One conversation for the doctor: history, why it escalated, drafts, generate / edit / approve. Receives a connection the SERVER confirmed as a doctor. */
export function ThreadDetail({ api, id }: { api: ApiClient; id: string }) {
  const { colors } = useTheme();
  const [data, setData] = useState<ThreadDetailData | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(true);
  const [editing, setEditing] = useState(false);
  const [details, setDetails] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reply, setReply] = useState('');
  const [message, setMessage] = useState('');
  const [objective, setObjective] = useState('');
  const [plan, setPlan] = useState('');
  const [note, setNote] = useState('');
  const ticket = useRef(0);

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
  const act = async (fn: () => Promise<void>) => {
    setBusy(true); setError(''); setNotice('');
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : t('doctorThreads.errorTitle')); setBusy(false); return; }
    await load();
  };
  const generate = () => act(async () => { await threadsApi.generateDraft(api, id); setWarnings([]); setEditing(false); setConfirming(false); setNotice(t('doctorThreads.draftMade')); });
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
  const sendMessage = () => {
    const words = message.trim();
    if (!draft || !escalated || editing || !words) return undefined;
    setConfirming(false); setWarnings([]);
    return act(async () => {
      const res = await threadsApi.saveEdit(api, id, { baseVersion: draft.version, replyText: words });
      recordDraftCheck(id, res.draft.version, res.warnings);
      setWarnings(res.warnings); setMessage('');
      setNotice(t('doctorThreads.saved'));
      setConfirming(res.warnings.length === 0); // never sent without the doctor's confirmation, and never while flagged
    });
  };
  const approve = () => draft && canApprove && act(async () => {
    await threadsApi.approve(api, id, draft.version);
    setConfirming(false); setWarnings([]); setNotice(t('doctorThreads.approvedDone'));
  });

  if (!data) {
    return (
      <View style={{ gap: spacing.md }}>
        {busy && !error ? <AppText accessibilityRole="alert" color={colors.muted}>{t('doctorThreads.loading')}</AppText> : null}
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

  return (
    <View style={styles.col}>
      <AppText variant="bodyStrong" color={colors.text}>{`${name} · ${t(STATUS_LABEL[thread.status])}`}</AppText>
      {error ? (
        <>
          <Problem text={error} />
          <Button variant="outline" icon="refresh-outline" label={t('doctorThreads.reload')} onPress={() => void reload()} />
        </>
      ) : null}
      {notice ? <AppText accessibilityRole="alert" color={colors.accentText}>{notice}</AppText> : null}
      <CaseAssignment api={api} intakeId={id} />
      {warnings.length ? (
        <View accessibilityRole="alert" style={[styles.warn, { backgroundColor: colors.cautionTint, borderColor: colors.cautionBase }]}>
          <AppText variant="bodyStrong" color={colors.caution}>{t('doctorThreads.warningsTitle')}</AppText>
          {warnings.map((w, i) => <AppText key={i} color={colors.caution}>{w}</AppText>)}
        </View>
      ) : null}

      <Card>
        <AppText variant="bodyStrong" color={colors.text}>{t('doctorThreads.whyEscalated')}</AppText>
        {thread.escalation ? (
          <>
            <AppText color={colors.dangerDark}>{`${thread.escalation.verdict} · ${thread.escalation.level}`}</AppText>
            {details && thread.escalation.firedRules.length ? <AppText variant="secondary" color={colors.muted}>{`${t('doctorThreads.rulesFired')}: ${thread.escalation.firedRules.join(', ')}`}</AppText> : null}
            {thread.escalation.firedRules.length ? <Button variant="text" label={t(details ? 'doctorReport.hideDetails' : 'doctorReport.showDetails')} onPress={() => setDetails((v) => !v)} /> : null}
          </>
        ) : <AppText color={colors.muted}>{t('doctorThreads.notEscalated')}</AppText>}
      </Card>

      {/* the conversation and its message box, drawn as the AI chat is. Send saves the words as the next draft, they are checked,
          and only then is approval asked */}
      <ConversationView items={data.messages.map((m) => ({ id: String(m.id), mine: m.role === 'doctor',
        author: t(ROLE_LABEL[m.role]), text: m.text, at: m.at.slice(0, 16).replace('T', ' ') }))} />
      <ThreadComposer value={message} onChange={setMessage} onSend={() => void sendMessage()} busy={busy}
        sendLabel={t('doctorThreads.composerSend')} inputLabel={t('doctorThreads.composerLabel')}
        offReason={escalated && draft && !editing ? null : t('doctorThreads.composerOff')}
        extras={<AttachmentButtons />} />

      <CaseReport api={api} id={id} />

      {data.differential && data.differential.length ? (
        <Card>
          <AppText variant="bodyStrong" color={colors.text}>{t('doctorThreads.differentialTitle')}</AppText>
          {data.differential.map((d, i) => <AppText key={i} color={colors.text}>{`${d.condition}: ${d.reason} (${d.source})`}</AppText>)}
        </Card>
      ) : null}

      <Card>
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
        {confirming && draft && canApprove ? (
          <View accessibilityRole="alert" style={[styles.warn, { borderColor: colors.accent, backgroundColor: colors.accentTint }]}>
            <AppText variant="bodyStrong" color={colors.text}>{t('doctorThreads.confirmTitle')}</AppText>
            <AppText color={colors.muted}>{t('doctorThreads.confirmBody')}</AppText>
            <AppText accessibilityLabel={draft.replyText} color={colors.text}>{draft.replyText}</AppText>
            <Button label={t('doctorThreads.confirmYes')} disabled={busy} onPress={() => void approve()} />
            <Button variant="outline" label={t('doctorThreads.cancel')} onPress={() => setConfirming(false)} />
          </View>
        ) : null}
        {!editing && !confirming ? (
          <View style={{ gap: spacing.sm }}>
            {escalated ? <Button label={t('doctorThreads.generate')} disabled={busy} onPress={() => void generate()} /> : null}
            {draft && thread.status !== 'doctor_replied' ? <Button variant="outline" label={t('doctorThreads.edit')} disabled={busy} onPress={startEdit} /> : null}
            {approvable ? <Button variant="outline" label={t('doctorThreads.approve')} disabled={busy || !canApprove} onPress={() => setConfirming(true)} /> : null}
            {approvable && !canApprove ? (
              <AppText accessibilityRole="alert" color={colors.caution}>{t(check === 'flagged' ? 'doctorThreads.approveFlagged' : 'doctorThreads.approveUnchecked')}</AppText>
            ) : null}
          </View>
        ) : null}
      </Card>

      {data.draftHistory.length > 1 ? (
        <Card>
          <AppText variant="bodyStrong" color={colors.text}>{t('doctorThreads.versionsTitle')}</AppText>
          {data.draftHistory.filter((d) => d.version !== draft?.version).map((d) => (
            <View key={d.id} style={{ gap: 2 }}>
              <AppText variant="secondary" color={colors.muted}>{t('doctorThreads.versionLine', { n: d.version, status: d.status })}</AppText>
              <AppText color={colors.text}>{d.replyText}</AppText>
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  col: { gap: spacing.md },
  input: { minHeight: MIN_TAP, borderWidth: 1, borderRadius: 12, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: 16, textAlignVertical: 'top' },
  warn: { borderWidth: 1, borderRadius: 12, padding: spacing.md, gap: spacing.sm },
});
