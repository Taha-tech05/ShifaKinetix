import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { bankFor, evaluate } from '../gate/evaluate';
import type { SafetyAnswer } from '../gate/evaluate';
import { recordCheckInStop } from '../server/checkInStops';
import { recordServerGate } from '../server/serverStop';
import { useT } from '../store/settings';
import type { ApiClient } from '../storage/apiClient';
import type { CheckInRecord } from '../storage/intakeStore';
import { BotBubble, UserBubble } from '../ui/chat';
import { useTheme } from '../ui/ThemeProvider';
import { careError, CareError } from './careError';
import { careErrorKey } from './careText';
import { checkInQuestions, HOW_NOW, sendCheckIn } from './checkInApi';
import type { CheckInReply, HowNow } from './checkInApi';
import { savedIntakeRegion } from './phoneAssessment';

interface Props {
  /** The patient's server connection, or null when not signed in as a patient. */
  api: ApiClient | null;
  intakeId: string | null;
  /** The assessment's region when the caller knows it. Otherwise the phone's saved record is read. */
  region?: string;
  /** Called once the server stored the check-in, so the thread can refresh its follow-up card. */
  onSent?: (reply: CheckInReply) => void;
}

/**
 * "How are you now?" The fixed hard-stop safety questions are asked again: fixed wording, no Skip, "Not sure" is unknown (one
 * clarifying follow-up, then see a doctor). The phone's own gate runs after every answer, so a danger answer shows at once, with
 * or without the server. There is no free-text note: typed words go only to the matcher or the chat route.
 * A calm result is shown only when the server's gate said so; a check-in that could not be sent is never reported as calm.
 */
export function CheckIn({ api, intakeId, region: known, onSent }: Props) {
  const t = useT();
  const [region, setRegion] = useState<string | null | undefined>(known);

  useEffect(() => {
    if (known || !intakeId) return;
    let live = true;
    void savedIntakeRegion(intakeId).then((r) => { if (live) setRegion(r ?? null); });
    return () => { live = false; };
  }, [known, intakeId]);

  if (!api) return <Note text={t('care.notConnected')} />;
  if (!intakeId) return <Note text={t('care.threadNoIntake')} />;
  if (region === undefined) return <Note text={t('care.listLoading')} />;
  if (region === null || checkInQuestions(region).length === 0) return <Note text={t('checkIn.unknownArea')} />;
  return <Steps key={`${intakeId}:${region}`} api={api} intakeId={intakeId} region={region} onSent={onSent} />;
}

type Sending = { state: 'idle' | 'sending' } | { state: 'sent'; reply: CheckInReply } | { state: 'failed'; error: CareError };

function Steps({ api, intakeId, region, onSent }: { api: ApiClient; intakeId: string; region: string; onSent?: (reply: CheckInReply) => void }) {
  const t = useT();
  const { colors } = useTheme();
  const questions = checkInQuestions(region);
  const [how, setHow] = useState<HowNow | null>(null);
  const [answers, setAnswers] = useState<SafetyAnswer[]>([]);
  const [clarifying, setClarifying] = useState(false);
  /** Set the moment the phone itself knows the answer is "see a doctor": nothing the server says can soften it. */
  const [phoneStop, setPhoneStop] = useState<'urgent' | 'unclear' | null>(null);
  const [sending, setSending] = useState<Sending>({ state: 'idle' });
  const id = useRef<string | null>(null);
  const busy = useRef(false);
  const [notSaved, setNotSaved] = useState(false);

  /** A retry keeps the id, so the server stores the check-in once. */
  const checkInId = useCallback(() => (id.current = id.current ?? randomUUID()), []);

  /** Stops this assessment's movement and advice screens at once, then logs it on the phone. Works without the server. */
  const hold = useCallback((record: Omit<CheckInRecord, 'checkInId'>) => {
    recordCheckInStop(intakeId, { verdict: record.verdict, level: record.level }); // first, and without waiting for anything
    void import('../storage/nativeStore')
      .then(async ({ openIntakeStore }) => (await openIntakeStore()).logCheckInStop(intakeId, { ...record, checkInId: checkInId() }))
      .catch(() => setNotSaved(true));
  }, [intakeId, checkInId]);

  const send = useCallback(async (status: HowNow, given: SafetyAnswer[]) => {
    if (busy.current) return;
    busy.current = true;
    setSending({ state: 'sending' });
    try {
      const reply = await sendCheckIn(api, intakeId, checkInId(), status, given);
      // a red flag also stops the movement and question screens of this assessment; a check-in never clears an earlier stop
      recordServerGate(intakeId, reply.gate, false);
      if (reply.gate.verdict !== 'SAFE' || reply.askAgain.length > 0) {
        hold({ from: 'server', verdict: reply.gate.verdict === 'RED_FLAG' ? 'RED_FLAG' : 'CLARIFY', level: reply.gate.level,
          firedRules: [], answers: given });
      }
      setSending({ state: 'sent', reply });
      onSent?.(reply);
    } catch (e) { setSending({ state: 'failed', error: careError(e) }); } finally { busy.current = false; }
  }, [api, intakeId, checkInId, hold, onSent]);

  /** The conversation so far: how they are, then each question with the patient's own answer. Added to only. */
  const said = (a: SafetyAnswer) => {
    if (a.value === null) return t('answer.notSure');
    if (typeof a.value === 'boolean') return t(a.value ? 'answer.yes' : 'answer.no');
    return questions.find((x) => x.questionId === a.questionId)?.options?.find((o) => o.value === a.value)?.label ?? String(a.value);
  };
  const history = how ? (
    <>
      <BotBubble>{t('checkIn.how')}</BotBubble>
      <UserBubble text={t(`checkIn.${how}` as const)} />
      {answers.map((a) => (
        <View key={a.questionId} style={styles.stack}>
          <BotBubble>{questions.find((x) => x.questionId === a.questionId)?.wording}</BotBubble>
          <UserBubble text={said(a)} />
        </View>
      ))}
    </>
  ) : null;
  const question = questions[answers.length];
  const done = phoneStop !== null || (how !== null && !question);
  const reply = sending.state === 'sent' ? sending.reply : null;
  const urgent = phoneStop === 'urgent' || reply?.gate.verdict === 'RED_FLAG';
  useEffect(() => {
    // Worsening must not be rendered as a calm check-in. The gate still independently decides danger answers above.
    if (how === 'worse' && sending.state === 'sent' && !urgent) router.replace('/report/urgent');
  }, [how, sending.state, urgent]);

  const give = (value: SafetyAnswer['value']) => {
    if (!how || !question || phoneStop) return;
    if (value === null && !clarifying) { setClarifying(true); return; } // one follow-up before "Not sure" is saved
    const answer: SafetyAnswer = { questionId: question.questionId, type: question.type as SafetyAnswer['type'], value,
      state: value === null ? 'unknown' : 'answered', ...(value === null ? { clarificationAttempted: true } : {}) };
    const next = [...answers, answer];
    setAnswers(next);
    setClarifying(false);
    const output = evaluate(next, bankFor(region));
    const urgent = output.verdict === 'RED_FLAG';
    if (urgent) setPhoneStop('urgent');
    else if (value === null) setPhoneStop('unclear'); // unknown on a hard-stop question is never treated as safe
    // logged and in force before anything is sent
    if (urgent || value === null) {
      hold({ from: 'phone', verdict: urgent ? 'RED_FLAG' : 'CLARIFY', level: urgent ? output.level : null,
        firedRules: output.firedRules, answers: next });
    }
    if (urgent || value === null || next.length === questions.length) void send(how, next);
  };

  if (!how) {
    return (
      <View style={styles.stack}>
        <AppText variant="secondary" color={colors.caution}>{t('checkIn.draft')}</AppText>
        <BotBubble>{t('checkIn.how')}</BotBubble>
        {HOW_NOW.map((h) => <Button key={h} variant="outline" label={t(`checkIn.${h}` as const)} onPress={() => setHow(h)} />)}
      </View>
    );
  }

  if (!done) {
    const choices: { label: string; value: SafetyAnswer['value'] }[] = question.type === 'yesno'
      ? [{ label: t('answer.yes'), value: true }, { label: t('answer.no'), value: false }]
      : (question.options ?? []).map((o) => ({ label: o.label, value: o.value }));
    return (
      <View style={styles.stack}>
        {history}
        <AppText variant="secondary" color={colors.muted}>{t('checkIn.step', { n: answers.length + 1, total: questions.length })}</AppText>
        <BotBubble>
          <AppText variant="bodyStrong" accessibilityRole="header">{question.wording}</AppText>
          {clarifying ? <AppText variant="body">{question.clarification}</AppText> : null}
        </BotBubble>
        {choices.map((c) => <Button key={String(c.value)} variant="outline" label={c.label} onPress={() => give(c.value)} />)}
        <Button variant="outline" label={t('answer.notSure')} onPress={() => give(null)} />
      </View>
    );
  }

  const unclear = !urgent && (phoneStop === 'unclear' || reply?.gate.verdict === 'CLARIFY' || (reply?.askAgain.length ?? 0) > 0);
  const delivery = sending.state === 'failed' ? (
    <Card tone="gray">
      <AppText variant="bodyStrong" accessibilityRole="alert">{t('checkIn.notSent')}</AppText>
      <AppText variant="secondary">{t(sending.error.kind === 'region' ? 'checkIn.areaNotAvailable' : careErrorKey(sending.error))}</AppText>
      {sending.error.kind === 'region' ? null : <Button variant="outline" label={t('checkIn.retry')} onPress={() => { void send(how, answers); }} />}
    </Card>
  ) : sending.state === 'sending' ? <AppText variant="secondary">{t('care.sending')}</AppText>
    : reply?.escalated ? <AppText variant="bodyStrong" accessibilityRole="alert">{t('connectDoctor.sent')}</AppText> : null;

  // the doctor screen is told WHICH assessment was checked, and whether the check-in arrived: it must never report another
  // assessment, or an unsent check-in, as having reached a doctor
  const connect = () => router.push({ pathname: '/report/doctor',
    params: { intake: intakeId, urgent: urgent ? '1' : '0', checkIn: sending.state === 'sent' ? 'sent' : 'unsent' } } as never);
  const saveProblem = notSaved ? <Card tone="gray"><AppText variant="body" accessibilityRole="alert">{t('checkIn.notSaved')}</AppText></Card> : null;

  if (urgent) {
    // the fixed red-flag view: see a doctor, 1122, the doctor. No advice and nothing else.
    return (
      <View style={styles.stack}>
        <AppText variant="h2" color={colors.danger} accessibilityRole="header">{t('urgent.title')}</AppText>
        <Button label={`${t('scene.callHelp')} · ${t('scene.callHelpSub')}`} icon="call-outline" onPress={() => { void Linking.openURL('tel:1122'); }} />
        <Button variant="outline" label={t('scene.connectDoctor')} onPress={connect} />
        {delivery}
        {saveProblem}
      </View>
    );
  }
  const calm = !unclear && reply?.gate.verdict === 'SAFE';
  return (
    <View style={styles.stack}>
      {history}
      {unclear ? <BotBubble tone="caution"><AppText variant="bodyStrong" accessibilityRole="alert">{t('checkIn.unclear')}</AppText></BotBubble> : null}
      {calm ? <BotBubble>{t(how === 'worse' || reply!.escalated ? 'checkIn.worseResult' : 'checkIn.noWarning')}</BotBubble> : null}
      {delivery}
      {saveProblem}
      {unclear || sending.state === 'failed' ? (
        <Button label={`${t('scene.callHelp')} · ${t('scene.callHelpSub')}`} icon="call-outline" onPress={() => { void Linking.openURL('tel:1122'); }} />
      ) : null}
      {sending.state === 'sending' ? null : <Button variant="outline" label={t('scene.connectDoctor')} onPress={connect} />}
    </View>
  );
}

function Note({ text }: { text: string }) {
  return <Card tone="gray"><AppText variant="body" accessibilityRole="alert">{text}</AppText></Card>;
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
