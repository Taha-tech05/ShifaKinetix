import type { FollowupType } from '../narrowing/live';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import type { LiveQuestion } from '../chat/liveAdapters';
import { LiveComposer } from '../chat/live/LiveComposer';
import { NOT_SURE_ID, QuestionBlock } from '../chat/live/QuestionBlock';
import { DotsRow } from '../chat/TypingIndicator';
import { useReduceMotion } from '../chat/useReduceMotion';
import { canCheckLang, canCheckTyped } from '../description/localDetector';
import { screenTyped } from '../description/screenTyped';
import { isRegionEnabled, regionKeyOf } from '../regions/registry';
import { useSettings, useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import { BotBubble, UserBubble } from '../ui/chat';
import { SceneHostContext } from '../ui/scene';
import { useTheme } from '../ui/ThemeProvider';
import { font } from '../ui/theme';
import { HelperCallout, OfflineBanner } from '../ui/feedback';
import { enterDown, useShake } from '../ui/motion';
import { AI_LABEL, getChat, sendChat, sendChatAnswer, startChat } from './chatApi';
import type { ChatLang } from './chatApi';
import { CareError, careError } from './careError';
import { careErrorKey } from './careText';
import { getEscalationReason } from './escalationApi';
import { savedIntakeRegion } from './phoneAssessment';
import { ensureUploadFinished } from '../server/autoUpload';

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
  const [busy, setBusy] = useState(false);
  const [escalated, setEscalated] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [doctorOnly, setDoctorOnly] = useState(false);
  const [error, setError] = useState<CareError | null>(null);
  // the chip the patient tapped on the pending question, shown as selected while the answer is sent (the patient's bubble is added
  // only once the server has taken it, so a failed send leaves the question open, as the red-flag questions do)
  const [picked, setPicked] = useState<string | null>(null);
  // the answers have not all reached the server yet, so the chat cannot start; "Try again" bumps `attempt`
  const [unsent, setUnsent] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reduce = useReduceMotion();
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
      if (page.messages.length === 0) void ensureUploadFinished(api, intakeId, () => live).then(async (sent) => {
        if (!live) return;
        if (!sent) { setUnsent(true); return; }
        const reply = await startChat(api, intakeId, regionKeyOf(regionId) ?? undefined, structureType ?? undefined);
        if (!live) return;
        if (reply.gate.verdict === 'RED_FLAG') { router.replace('/report/urgent'); return; }
        if (reply.gate.verdict === 'CLARIFY') { router.replace(reply.next?.questionId ? `/report/danger?review=${reply.next.questionId}` as never : '/report/danger'); return; }
        if (reply.gate.level !== 'ROUTINE') setDoctorOnly(true);
        setRows([{ key: `a${++counter.current}`, role: 'assistant', text: reply.reply.text,
          aiLabel: `${reply.aiLabel} · draft, awaiting clinician review`, next: reply.next, kind: reply.reply.kind }]);
      }).catch((e) => { if (live) fail(e); });
    }).catch((e) => { if (live) fail(e); });
    return () => { live = false; };
  }, [ready, api, intakeId, fail, regionId, structureType, attempt]);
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
        <Button label={t('result.talkDoctor')} variant="outline" onPress={() => router.push('/report/doctor')} />
      </Animated.View>
    );
  }

  const send = async (typed: string) => {
    const value = typed.trim();
    if (!value || busy || !canCheckLang(regionKeyOf(regionId), language ?? 'en')) return;
    setBusy(true); setError(null);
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
    const label = value === 'unknown' ? t('answer.notSure') : value;
    setBusy(true); setError(null); setPicked(value === 'unknown' ? NOT_SURE_ID : value);
    try {
      const reply = await sendChatAnswer(api, intakeId, questionId, value, await savedIntakeRegion(intakeId));
      // the server took the answer: it now shows as the patient's message under the question (append only)
      setRows((r) => [...r, { key: `p${++counter.current}`, role: 'patient', text: label }]);
      if (reply.escalated || reply.gate.verdict === 'RED_FLAG' || reply.threadStatus === 'escalated') {
        setEscalated(true);
        void getEscalationReason(api, intakeId).then(setReason);
        return;
      }
      if (reply.gate.verdict === 'CLARIFY') { router.replace(reply.next?.questionId ? `/report/danger?review=${reply.next.questionId}` as never : '/report/danger'); return; }
      if (reply.gate.level !== 'ROUTINE') setDoctorOnly(true);
      setRows((r) => [...r, { key: `a${++counter.current}`, role: 'assistant', text: reply.reply.text,
        aiLabel: `${reply.aiLabel} · draft, awaiting clinician review`, next: reply.next, kind: reply.reply.kind }]);
    } catch (e) { fail(e); } finally { setBusy(false); setPicked(null); }
  };
  const last = rows[rows.length - 1];
  const pending = [...rows].reverse().find((r) => r.role === 'assistant')?.next;
  const questionPending = pending?.action === 'ask_question' && pending.questionId && pending.options ? pending : null;
  const qa = pending?.action === 'qa' || rows.some((r) => r.kind === 'explanation');
  const starting = rows.length === 0 && !error && !unsent;

  return (
    <View style={styles.stack}>
      <AppText variant="secondary">{t('care.assistantIntro')}</AppText>
      {rows.map((r) => {
        // a message that arrives now enters like the red-flag messages; the history read back from the server is simply there
        const fresh = !r.key.startsWith('s');
        const note = r.aiLabel ? <Text style={[font.caption, { color: colors.muted }]}>{r.aiLabel}</Text> : null;
        if (r === last && r.role === 'assistant' && questionPending) {
          const lq: LiveQuestion = {
            chat: { id: questionPending.questionId!, type: 'narrowing', text: r.text,
              options: questionPending.options!.map((o) => ({ id: o, label: o })),
              allow_free_text: false, allow_skip: false, allow_not_sure: true, needs_body: false, label: r.aiLabel },
            valueOf: (id) => id,
          };
          return (
            // the same question block and pills as the red-flag questions. A tap answers at once: this chat is not the body
            // screen's shared message box, so the block is told there is no host
            <SceneHostContext.Provider key={r.key} value={false}>
              <QuestionBlock lq={lq} selectedId={picked} disabled={busy} stream={fresh} reduceMotion={reduce} extra={note}
                onChoose={(optionId, source) => { void answer(questionPending.questionId!, source === 'chip' && optionId ? optionId : 'unknown'); }} />
            </SceneHostContext.Provider>
          );
        }
        return (
          <Animated.View key={r.key} entering={fresh ? enterDown(reduce) : undefined}>
            {r.role === 'patient' ? <UserBubble text={r.text} avatar /> : (
              <BotBubble label={r.aiLabel ? `${r.text} ${r.aiLabel}` : r.text}>
                <Text style={[font.body, { color: colors.text }]}>{r.text}</Text>
                {note}
              </BotBubble>
            )}
          </Animated.View>
        );
      })}
      {/* the same three dots in the assistant's bubble as before each red-flag question */}
      {busy || starting ? (
        <Animated.View testID="assistant-loading" entering={enterDown(reduce)}>
          <BotBubble label={t('chat.typing')}><DotsRow reduceMotion={reduce} /></BotBubble>
        </Animated.View>
      ) : null}
      {unsent ? (
        <>
          <HelperCallout testID="assistant-unsent" icon="cloud-upload-outline" text={t('care.stillSending')} />
          <Button label={t('care.tryAgain')} variant="outline" onPress={() => { setUnsent(false); setAttempt((n) => n + 1); }} />
        </>
      ) : null}
      <OfflineBanner />
      {error ? <HelperCallout testID="assistant-error" icon="alert-circle-outline" text={t(careErrorKey(error))} /> : null}
      {!doctorOnly && !questionPending && qa && error?.kind !== 'region' ? (
        <LiveComposer draft={null} canType processing={busy} reduceMotion={reduce} inputLabel={t('care.inputLabel')} placeholder={t('care.inputHint')}
          onSendDraft={() => undefined} onSendText={(value) => { void send(value); }} />
      ) : null}
    </View>
  );
}

function Note({ text }: { text: string }) {
  // no "Talk to a doctor" here: the choice under the report already offers it, once
  return <View style={styles.stack}>
    <Card tone="gray"><AppText variant="body" accessibilityRole="alert">{text}</AppText></Card>
  </View>;
}

const styles = StyleSheet.create({ stack: { gap: 12 }, alert: { padding: 14, borderRadius: 20, borderWidth: 1 } });
