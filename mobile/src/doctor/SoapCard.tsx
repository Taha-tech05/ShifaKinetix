import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Chip } from '../ui/Chip';
import { useT } from '../store/settings';
import { GlassCard } from '../ui/GlassCard';
import { useTheme } from '../ui/ThemeProvider';
import { SkeletonLines } from '../ui/motion';
import { useIsOffline } from '../ui/network';
import { careSummaryText } from './soapDraft';
import type { SoapCardText } from './soapDraft';

type Decision = 'pending' | 'approved' | 'rejected';
const PARTS = ['s', 'o', 'a', 'p'] as const;
const LETTER = { s: 'S', o: 'O', a: 'A', p: 'P' } as const;
const TITLE = { s: 'Subjective', o: 'Objective', a: 'Assessment', p: 'Plan' } as const;

interface Props {
  /** The text built from the loaded report. Null while the report is still loading (a skeleton is shown, never partial text). */
  card: SoapCardText | null;
  /** The server already holds an approved reply for this case. */
  alreadyApproved?: boolean;
  /** False when nothing can be sent to this patient now (the case is not open for a reply). */
  canSend: boolean;
  /** Sends the plain care summary through the screen's own reply path (it saves the reply, then approves it). Throws when it fails. */
  onApprove: (summary: string) => Promise<void>;
  /** Called after the summary was sent, so the screen can open the patient chat. */
  onSent?: () => void;
  /** Asks the server's AI for plan wording (only for referred cases, only when the doctor taps). Absent = no such button. */
  onSuggestPlan?: () => Promise<{ text: string | null; reason: string }>;
  /** The three self-care snippets are offered only on a safe result; after a red flag only the in-person exam line is. */
  selfCareSnippets?: boolean;
}

const SNIPPETS = [['snipRest', true], ['snipRom', true], ['snipPack', true], ['snipExam', false]] as const;

/**
 * The doctor-only SOAP and draft-diagnosis card. Nothing here reaches the patient until the doctor taps Approve & Send: then only a
 * plain care summary (S, O, the doctor-confirmed primary diagnosis and P; the full differential is never copied in) goes through the existing reply path. Reject keeps the draft
 * on this phone only. The doctor can edit S, O, A and P first.
 */
export function SoapCard({ card, alreadyApproved = false, canSend, onApprove, onSent, onSuggestPlan, selfCareSnippets = true }: Props) {
  const { colors } = useTheme();
  const t = useT();
  const offline = useIsOffline();
  const [decision, setDecision] = useState<Decision>(alreadyApproved ? 'approved' : 'pending');
  const [edits, setEdits] = useState<SoapCardText | null>(null);
  const [draft, setDraft] = useState<SoapCardText | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sentNote, setSentNote] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiUsed, setAiUsed] = useState(false);
  const shown = edits ?? card;
  const editing = draft !== null;
  const status = decision === 'approved' ? { text: t('doctorFixes.soapApproved'), color: colors.accentText, bg: colors.accentTint }
    : decision === 'rejected' ? { text: t('doctorFixes.soapRejected'), color: colors.danger, bg: colors.dangerTint }
    : { text: t('doctorFixes.soapPending'), color: colors.caution, bg: colors.cautionTint };

  /** One line added to the Plan (never twice); the doctor can still edit everything before approving. */
  const addToPlan = (line: string) => {
    const base = draft ?? shown;
    if (!base || base.p.includes(line)) return;
    const next = { ...base, p: base.p.trim() ? `${base.p.trim()}
${line}` : line };
    if (draft) setDraft(next); else setEdits(next);
  };
  const suggest = async () => {
    if (!onSuggestPlan || aiBusy) return;
    setAiBusy(true); setAiNote(null);
    try {
      const r = await onSuggestPlan();
      if (r.text) { addToPlan(r.text); setAiUsed(true); }
      else setAiNote(t(r.reason === 'off' ? 'doctorFixes.soapSuggestOff' : 'doctorFixes.soapSuggestNone'));
    } catch { setAiNote(t('doctorFixes.soapSuggestFailed')); }
    finally { setAiBusy(false); }
  };

  const approve = async () => {
    if (!shown || busy) return;
    setBusy(true); setFailed(false);
    try {
      await onApprove(careSummaryText(shown, t));
      setDecision('approved'); setSentNote(true); onSent?.();
    } catch { setFailed(true); }
    finally { setBusy(false); }
  };

  return (
    <GlassCard airy padding={14} style={styles.card}>
      <View testID="soap-card" style={styles.card}>
        <View style={styles.head}>
          <AppText variant="bodyStrong" accessibilityRole="header" style={styles.grow}>{t('doctorFixes.soapTitle')}</AppText>
          <View style={[styles.pill, { backgroundColor: status.bg }]} testID="soap-status">
            <AppText variant="secondary" color={status.color} style={styles.bold}>{status.text}</AppText>
          </View>
        </View>
        <AppText variant="secondary" color={colors.caution}>{t('doctorFixes.soapDraftLabel')}</AppText>
        {decision !== 'approved' ? (
          <View style={[styles.pill, styles.lock, { borderColor: colors.line }]}>
            <Ionicons name="lock-closed-outline" size={14} color={colors.muted} />
            <AppText variant="secondary" color={colors.muted}>{t('doctorFixes.soapDoctorOnly')}</AppText>
          </View>
        ) : null}
        {!shown ? (
          <><SkeletonLines testID="soap-skeleton" /><AppText variant="secondary" color={colors.muted}>{t('doctorFixes.soapLoading')}</AppText></>
        ) : PARTS.map((k) => (
          <View key={k} style={styles.part}>
            <View style={[styles.letter, { backgroundColor: colors.accentTint }]}><AppText variant="secondary" color={colors.accentText} style={styles.bold}>{LETTER[k]}</AppText></View>
            <View style={styles.grow}>
              <AppText variant="secondary" color={colors.muted}>{TITLE[k]}</AppText>
              {k === 'a' ? (
                <View style={styles.dx} testID="soap-dx">
                  <AppText variant="bodyStrong">{t('doctorFixes.soapDxTitle')}</AppText>
                  {editing ? (
                    <TextInput testID="soap-edit-dx" value={draft.dx} onChangeText={(v) => setDraft({ ...draft, dx: v })} accessibilityLabel={t('doctorFixes.soapDxTitle')}
                      style={[styles.input, { color: colors.text, borderColor: colors.lineStrong, backgroundColor: colors.surface }]} />
                  ) : <AppText color={colors.text}>{shown.dx || '-'}</AppText>}
                  <AppText variant="secondary" color={colors.muted}>{t('doctorFixes.soapDxHint')}</AppText>
                </View>
              ) : null}
              {editing ? (
                <TextInput testID={`soap-edit-${k}`} value={draft[k]} onChangeText={(v) => setDraft({ ...draft, [k]: v })} multiline accessibilityLabel={TITLE[k]}
                  style={[styles.input, { color: colors.text, borderColor: colors.lineStrong, backgroundColor: colors.surface }]} />
              ) : (k === 'a' && !shown.a ? null : <AppText color={colors.text}>{shown[k] || '-'}</AppText>)}
              {k === 'p' && decision !== 'approved' ? (
                <View style={styles.snips} testID="soap-snippets">
                  {aiUsed ? <AppText variant="secondary" color={colors.ai}>{t('doctorFixes.soapAiLabel')}</AppText> : null}
                  {onSuggestPlan ? <Button variant="outline" label={t(aiBusy ? 'doctorFixes.soapSuggestBusy' : 'doctorFixes.soapSuggestPlan')} disabled={aiBusy || busy} onPress={() => void suggest()} /> : null}
                  {aiNote ? <AppText variant="secondary" color={colors.caution} accessibilityRole="alert">{aiNote}</AppText> : null}
                  <AppText variant="secondary" color={colors.muted}>{t('doctorFixes.soapSnippetsTitle')}</AppText>
                  <View style={styles.chips}>
                    {SNIPPETS.filter(([, selfCare]) => selfCareSnippets || !selfCare).map(([key]) => (
                      <Chip key={key} pill label={t(`doctorFixes.${key}`)} onPress={() => addToPlan(t(`doctorFixes.${key}`))} />
                    ))}
                  </View>
                </View>
              ) : null}
            </View>
          </View>
        ))}
        {decision === 'rejected' ? <AppText variant="secondary" color={colors.muted}>{t('doctorFixes.soapRejectedNote')}</AppText> : null}
        {sentNote ? <AppText variant="secondary" color={colors.accentText} accessibilityRole="alert">{t('doctorFixes.soapSent')}</AppText> : null}
        {failed ? <AppText variant="secondary" color={colors.caution} accessibilityRole="alert" testID="soap-failed">{t('doctorFixes.soapSendFailed')}</AppText> : null}
        {offline && decision === 'pending' ? <AppText variant="secondary" color={colors.caution} accessibilityRole="alert">{t('doctorFixes.soapOffline')}</AppText> : null}
        {editing ? (
          <View style={styles.actions}>
            <Button label={t('doctorFixes.soapSave')} onPress={() => { setEdits(draft); setDraft(null); }} />
            <Button variant="outline" label={t('doctorFixes.soapCancel')} onPress={() => setDraft(null)} />
          </View>
        ) : decision === 'pending' ? (
          <View style={styles.actions}>
            <Button variant="outline" label={t('doctorFixes.soapEdit')} disabled={!shown || busy} onPress={() => shown && setDraft(shown)} />
            <Button variant="outline" label={t('doctorFixes.soapReject')} disabled={!shown || busy} onPress={() => setDecision('rejected')} />
            <Button label={t('doctorFixes.soapApprove')} disabled={!shown || !canSend || busy} onPress={() => void approve()} />
            {!shown ? <AppText variant="secondary" color={colors.muted}>{t('doctorFixes.soapNotLoaded')}</AppText> : null}
          </View>
        ) : decision === 'rejected' ? (
          <Button variant="outline" label={t('doctorFixes.soapEdit')} onPress={() => setDecision('pending')} />
        ) : null}
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  grow: { flex: 1 },
  bold: { fontWeight: '700' },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  lock: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, alignSelf: 'flex-start' },
  part: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  letter: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 12, padding: 10, fontSize: 15, textAlignVertical: 'top' },
  dx: { gap: 4, marginBottom: 6 },
  snips: { gap: 8, marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: { gap: 8 },
});
