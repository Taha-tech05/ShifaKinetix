import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Chip } from '../ui/Chip';
import type { AiSoap } from './threadsApi';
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
  /** The server's grounded AI wording, asked for once when the card has its text. It never throws; `soap: null` keeps the phone's own text. */
  loadAi?: () => Promise<AiSoap>;
  /** The three self-care snippets are offered only on a safe result; after a red flag only the in-person exam line is. */
  selfCareSnippets?: boolean;
}

const SNIPPETS = [['snipRest', true], ['snipRom', true], ['snipPack', true], ['snipExam', false]] as const;

/**
 * The doctor-only SOAP and draft-diagnosis card. Nothing here reaches the patient until the doctor taps Approve & Send: then only a
 * plain care summary (S, O, the doctor-confirmed primary diagnosis and P; the full differential is never copied in) goes through the existing reply path.
 * The text is filled in when the case opens (the server's grounded AI wording, else the phone's own). Reject removes the draft from view and
 * sends nothing. The doctor can edit S, O, A, P and the plan snippets first.
 */
export function SoapCard({ card, alreadyApproved = false, canSend, onApprove, onSent, loadAi, selfCareSnippets = true }: Props) {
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
  const [ai, setAi] = useState<AiSoap | null>(null);
  const asked = useRef(false);
  const shown = edits ?? card;
  const editing = draft !== null;
  const status = decision === 'approved' ? { text: t('doctorFixes.soapApproved'), color: colors.accentText, bg: colors.accentTint }
    : decision === 'rejected' ? { text: t('doctorFixes.soapRejected'), color: colors.danger, bg: colors.dangerTint }
    : { text: t('doctorFixes.soapPending'), color: colors.caution, bg: colors.cautionTint };

  /** One line added to the Plan (never twice); the doctor can still edit everything before accepting. */
  const addToPlan = (line: string) => {
    const base = draft ?? shown;
    if (!base || base.p.includes(line)) return;
    const next = { ...base, p: base.p.trim() ? `${base.p.trim()}
${line}` : line };
    if (draft) setDraft(next); else setEdits(next);
  };

  // When the card has its text, ask the server's AI once for grounded wording and put it in. The primary diagnosis stays the server's #1
  // candidate (the model never writes it). Nothing the doctor has already typed is overwritten. No answer = the phone's own text stays.
  useEffect(() => {
    if (!card || !loadAi || asked.current || alreadyApproved) return;
    asked.current = true;
    setAiBusy(true);
    let live = true;
    void loadAi().then((r) => {
      if (!live) return;
      setAi(r);
      if (r.soap) setEdits((cur) => cur ?? { ...card, s: r.soap!.s, o: r.soap!.o, a: r.soap!.a, p: r.soap!.p });
    }).catch(() => undefined).finally(() => { if (live) setAiBusy(false); });
    return () => { live = false; };
  }, [card, loadAi, alreadyApproved]);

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
        <AppText variant="secondary" color={ai?.soap ? colors.ai : colors.caution} testID="soap-badge" style={styles.bold}>
          {ai?.soap ? t(ai.sources.length ? 'doctorFixes.soapAiRagBadge' : 'doctorFixes.soapAiBadge') : t('doctorFixes.soapDraftLabel')}
        </AppText>
        {aiBusy ? <AppText variant="secondary" color={colors.muted}>{t('doctorFixes.soapAiLoading')}</AppText> : null}
        {ai?.soap && ai.sources.length ? (
          <AppText variant="secondary" color={colors.muted} testID="soap-sources">
            {t('doctorFixes.soapSources', { label: ai.label ?? 'StatPearls' })}: {[...new Set(ai.sources.map((x) => `${x.title} (${x.source})`))].join('; ')}
          </AppText>
        ) : null}
        {decision !== 'approved' ? (
          <View style={[styles.pill, styles.lock, { borderColor: colors.line }]}>
            <Ionicons name="lock-closed-outline" size={14} color={colors.muted} />
            <AppText variant="secondary" color={colors.muted}>{t('doctorFixes.soapDoctorOnly')}</AppText>
          </View>
        ) : null}
        {!shown ? (
          <><SkeletonLines testID="soap-skeleton" /><AppText variant="secondary" color={colors.muted}>{t('doctorFixes.soapLoading')}</AppText></>
        ) : decision === 'rejected' ? null : PARTS.map((k) => (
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
              {k === 'p' && editing ? (
                <View style={styles.snips} testID="soap-snippets">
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
