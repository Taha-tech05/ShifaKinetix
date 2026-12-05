import type { FollowupType } from '../narrowing/live';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ConversationView } from '../chat/thread/ConversationView';
import { ThreadComposer } from '../chat/thread/ThreadComposer';
import { canCheckLang, canCheckTyped } from '../description/localDetector';
import { screenTyped } from '../description/screenTyped';
import { isRegionEnabled, regionKeyOf } from '../regions/registry';
import { useSettings, useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import { useTheme } from '../ui/ThemeProvider';
import { HelperCallout, OfflineBanner } from '../ui/feedback';
import { SkeletonLines, useShake } from '../ui/motion';
import { AI_LABEL, getChat, sendChat, sendChatAnswer, startChat } from './chatApi';
import type { ChatLang } from './chatApi';
import { CareError, careError } from './careError';
import { careErrorKey } from './careText';
import { getEscalationReason } from './escalationApi';
import { savedIntakeRegion } from './phoneAssessment';

interface Row { key: string; role: 'patient' | 'assistant'; text: string; aiLabel?: string; next?: import('./chatApi').ChatReply['next']; kind?: string }

interface Props {
  /** The patient's server connection, or null when not signed in as a patient. */
  api: ApiClient | null;
  intakeId: string | null;
  /** The intake's own region id. Availability comes from the region registry, never from a hard-coded region. */
  regionId: string | null | undefined;
  /** Where the structure step ended, if on a joint, bone or nerve: sent once, when the chat starts, to choose its follow-ups. */
  structureType?: FollowupType | null;
}

/**
 * The AI chat on the real server API. Only mounted inside SafeGuard (verdict SAFE). It never writes a reply itself: every assistant
 * line comes from the server (already filtered) with the server's own AI label. If the thread escalates, only the fixed urgent
 * message is shown, with no AI text. History is append-only.
 */
export function AssistantChat({ api, intakeId, regionId, structureType }: Props) {
  const t = useT();
  const { colors } = useTheme();
  const language = useSettings((s) => s.language) as ChatLang | null;
  const [rows, setRows] = useState<Row[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [escalated, setEscalated] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [doctorOnly, setDoctorOnly] = useState(false);
  const [error, setError] = useState<CareError | null>(null);
  const counter = useRef(0);
  const regionOk = isRegionEnabled(regionId);
  // typing is offered only where typed words can be checked for danger signs, and that is said BEFORE anything is typed
  const regionCheckable = canCheckTyped(regionKeyOf(regionId));
  const languageCheckable = canCheckLang(regionKeyOf(regionId), language ?? 'en');
  const checkable = regionCheckable && languageCheckable;
  const ready = !!api && !!intakeId && regionOk && checkable;

  const fail = useCallback((e: unknown) => setError(careError(e)), []);

  // Restore what was already said (read only; no retry loop when the server says the area is not available).
  useEffect(() => {
    if (!ready || !api || !intakeId) return;
    let live = true;
    getChat(api, intakeId).then((page) => {
      if (!live) return;
      if (page.status === 'escalated') {
        setEscalated(true);
        void getEscalationReason(api, intakeId).then((r) => { if (live) setReason(r); });
        return;
      }
      setRows(page.messages.filter((m) => m.role !== 'doctor' && m.meta.to !== 'doctor').map((m) => ({ key: `s${m.id}`, role: m.role as 'patient' | 'assistant', text: m.text,
        next: (m.meta.next as Row['next']) ?? (m.kind === 'explanation' ? { action: 'qa' } : undefined), kind: m.kind,
        aiLabel: m.role === 'assistant' ? `${AI_LABEL} · draft, awaiting clinician review` : undefined })));
      if (page.messages.length === 0) void startChat(api, intakeId, regionKeyOf(regionId) ?? undefined, structureType ?? undefined).then((reply) => {
        if (!live) return;
        if (reply.gate.verdict === 'RED_FLAG') { router.replace('/report/urgent'); return; }
        if (reply.gate.verdict === 'CLARIFY') { router.replace(reply.next?.questionId ? `/report/danger?review=${reply.next.questionId}` as never : '/report/danger'); return; }
        if (reply.gate.level !== 'ROUTINE') setDoctorOnly(true);
        setRows([{ key: `a${++counter.current}`, role: 'assistant', text: reply.reply.text,
          aiLabel: `${reply.aiLabel} · draft, awaiting clinician review`, next: reply.next, kind: reply.reply.kind }]);
      }).catch((e) => { if (live) fail(e); });
    }).catch((e) => { if (live) fail(e); });
    return () => { live = false; };
  }, [ready, api, intakeId, fail, regionId, structureType]);
  // the gate escalated the thread: the urgent card shakes once (and a guarded haptic fires); none under reduced motion
  const shake = useShake(escalated);

  if (!api) return <Note text={t('care.notConnected')} />;
  if (!regionOk) return <Note text={t('care.notAvailable')} />;
  if (!regionCheckable) return <Note text={t('care.typedOffArea')} />;
  if (!languageCheckable) return <Note text={t('care.typedOffLanguage')} />;
  if (!intakeId) return <Note text={t('care.threadNoIntake')} />;

  if (escalated) {
    return (
      <Animated.View style={[styles.stack, styles.alert, { backgroundColor: colors.dangerTint, borderColor: colors.dangerBorder }, shake]}>
        <AppText variant="h2" color={colors.danger} accessibilityRole="header">{t('urgent.title')}</AppText>
        {reason ? <AppText variant="secondary" color={colors.text}>{t('triage.because', { reasons: reason.replace(/[:.].*$/, '').trim() })}</AppText> : null}
        <Button label={`${t('scene.callHelp')} · ${t('scene.callHelpSub')}`} icon="call-outline" onPress={() => { void Linking.openURL('tel:1122'); }} />
        <Button label="Talk to a doctor" variant="outline" onPress={() => router.push('/report/doctor')} />
      </Animated.View>
    );
  }

  const send = async () => {
    const value = text.trim();
    if (!value || busy || !canCheckLang(regionKeyOf(regionId), language ?? 'en')) return;
    setBusy(true); setError(null); setText('');
    const mine: Row = { key: `p${++counter.current}`, role: 'patient', text: value };
    setRows((r) => [...r, mine]);
    // checked on the phone first: a danger phrase holds the fixed question at once, also when the server cannot be reached
    screenTyped(intakeId, regionId, value);
    try {
      // the region of THIS assessment, not of whatever is picked on the body now: they can differ
      const reply = await sendChat(api, intakeId, value, language ?? undefined, await savedIntakeRegion(intakeId));
      if (reply.escalated || reply.gate.verdict === 'RED_FLAG' || reply.threadStatus === 'escalated') {
        setEscalated(true);
        void getEscalationReason(api, intakeId).then(setReason);
        return;
      }
      if (reply.gate.verdict === 'CLARIFY') { router.replace(reply.next?.questionId ? `/report/danger?review=${reply.next.questionId}` as never : '/report/danger'); return; }
      if (reply.gate.level !== 'ROUTINE') { setDoctorOnly(true); }
      setRows((r) => [...r, { key: `a${++counter.current}`, role: 'assistant', text: reply.reply.text,
        aiLabel: `${reply.aiLabel} · draft, awaiting clinician review`, next: reply.next, kind: reply.reply.kind }]);
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  const answer = async (questionId: string, value: string) => {
    if (busy || !api || !intakeId) return;
    const label = value === 'unknown' ? 'Not sure' : value;
    setBusy(true); setError(null);
    setRows((r) => [...r, { key: `p${++counter.current}`, role: 'patient', text: label }]);
    try {
      const reply = await sendChatAnswer(api, intakeId, questionId, value, await savedIntakeRegion(intakeId));
      if (reply.escalated || reply.gate.verdict === 'RED_FLAG' || reply.threadStatus === 'escalated') {
        setEscalated(true);
        void getEscalationReason(api, intakeId).then(setReason);
        return;
      }
      if (reply.gate.verdict === 'CLARIFY') { router.replace(reply.next?.questionId ? `/report/danger?review=${reply.next.questionId}` as never : '/report/danger'); return; }
      if (reply.gate.level !== 'ROUTINE') setDoctorOnly(true);
      setRows((r) => [...r, { key: `a${++counter.current}`, role: 'assistant', text: reply.reply.text,
        aiLabel: `${reply.aiLabel} · draft, awaiting clinician review`, next: reply.next, kind: reply.reply.kind }]);
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const pending = [...rows].reverse().find((r) => r.role === 'assistant')?.next;
  const questionPending = pending?.action === 'ask_question' && pending.questionId && pending.options ? pending : null;
  const qa = pending?.action === 'qa' || rows.some((r) => r.kind === 'explanation');

  return (
    <View style={styles.stack}>
      <Card tone="gray"><AppText variant="secondary">Demo only, not for real patients.</AppText></Card>
      <AppText variant="secondary">{t('care.assistantIntro')}</AppText>
      <ConversationView items={rows.map((r) => ({ id: r.key, mine: r.role === 'patient',
        author: r.role === 'patient' ? t('care.you') : t('care.assistantName'), text: r.text, note: r.aiLabel }))} />
      {busy && !questionPending ? <SkeletonLines testID="assistant-loading" label={t('care.sending')} /> : null}
      <OfflineBanner />
      {error ? <HelperCallout testID="assistant-error" icon="alert-circle-outline" text={t(careErrorKey(error))} /> : null}
      {questionPending ? <View style={styles.stack}>
        {questionPending.options?.map((option) => <Button key={option} label={option} variant="outline" disabled={busy}
          onPress={() => { void answer(questionPending.questionId!, option); }} />)}
        <Button label="Not sure" variant="outline" disabled={busy} onPress={() => { void answer(questionPending.questionId!, 'unknown'); }} />
      </View> : null}
      {!doctorOnly && !questionPending && qa && error?.kind !== 'region' ? (
        <ThreadComposer value={text} onChange={setText} onSend={() => { void send(); }} busy={busy}
          sendLabel={busy ? t('care.sending') : t('care.send')} inputLabel={t('care.inputLabel')} placeholder={t('care.inputHint')} />
      ) : null}
      <Button label="Talk to a doctor" variant="outline" onPress={() => router.push('/report/doctor')} />
    </View>
  );
}

function Note({ text }: { text: string }) {
  return <View style={styles.stack}>
    <Card tone="gray"><AppText variant="body" accessibilityRole="alert">{text}</AppText></Card>
    <Button label="Talk to a doctor" variant="outline" onPress={() => router.push('/report/doctor')} />
  </View>;
}

const styles = StyleSheet.create({ stack: { gap: 12 }, alert: { padding: 14, borderRadius: 20, borderWidth: 1 } });
