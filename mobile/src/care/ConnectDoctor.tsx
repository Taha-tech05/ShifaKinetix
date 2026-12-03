import { useMemo, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import type { ApiClient } from '../storage/apiClient';
import type { TKey } from '../i18n';
import { DoctorList } from '../handoff/doctors/DoctorList';
import { liveDoctorDirectory } from '../handoff/doctors/liveDirectory';
import { useT } from '../store/settings';
import { BotBubble } from '../ui/chat';
import { useTheme } from '../ui/ThemeProvider';
import { getChat, sendChat } from './chatApi';
import { careError } from './careError';
import { careErrorKey } from './careText';
import { openAssessmentId, savedIntakeRegion } from './phoneAssessment';
import { MyCareThread } from './MyCareThread';

/** What is sent to the server to ask for a doctor. Fixed English text, so the doctor can read it and no typed words are involved. */
export const ASK_DOCTOR_MESSAGE = 'Please ask a doctor to look at my answers.';

interface Props {
  /** The patient's server connection, or null when not signed in as a patient. */
  api: ApiClient | null;
  intakeId: string | null;
  /** True after a RED_FLAG verdict: only "see a doctor now", the call, and the way to reach a doctor are shown. */
  urgent: boolean;
  /** `intakeId` was named by the caller (a check-in), so it need not be the assessment that is open. */
  named?: boolean;
  /** A check-in for this assessment has not arrived: nothing is sent and nothing is reported as sent. */
  unsentCheckIn?: boolean;
}

/** Is this assessment's thread already with the doctor? False also when the server cannot say: sending is then still tried. */
async function onDoctorList(api: ApiClient, intakeId: string): Promise<boolean> {
  try {
    const { status } = await getChat(api, intakeId, { limit: 1 });
    return status === 'escalated' || status === 'doctor_replied';
  } catch { return false; }
}

/**
 * Connect to a doctor. Rescue 1122 is always there and needs no server. After a danger sign the patient can send the assessment to the
 * doctor's list: the server raises the conversation from its OWN gate on the saved answers. An uploaded red flag is already raised, in
 * every region, so that is checked first: it needs no message, and messages are refused where typed text is not switched on. No AI text
 * and no advice is ever shown here (MyCareThread shows the patient's messages and the doctor's APPROVED replies only).
 */
export function ConnectDoctor({ api, intakeId, urgent, named = false, unsentCheckIn = false }: Props) {
  const t = useT();
  const { colors } = useTheme();
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [problem, setProblem] = useState<TKey | null>(null);
  const [version, setVersion] = useState(0);
  // after a danger sign the server raises the case on the doctors' list itself: the "send" button above is for that
  const live = useMemo(() => (api && !urgent ? liveDoctorDirectory(api, !named) : undefined), [api, urgent, named]);

  const send = async () => {
    if (!api || !intakeId || unsentCheckIn || state !== 'idle') return;
    setState('sending');
    setProblem(null);
    const listed = () => { setState('sent'); setVersion((v) => v + 1); };
    // `intakeId` is the latest assessment the server confirmed. If a different one is open here, that one has not arrived, and
    // neither sending nor reporting the older one may be shown as these answers reaching a doctor.
    const open = named ? null : await openAssessmentId();
    if (open && open !== intakeId) { setState('idle'); setProblem('connectDoctor.notUploaded'); return; }
    if (await onDoctorList(api, intakeId)) { listed(); return; }
    try {
      const reply = await sendChat(api, intakeId, ASK_DOCTOR_MESSAGE, 'en', await savedIntakeRegion(intakeId));
      if (!reply.escalated) { setState('idle'); setProblem('connectDoctor.notListed'); return; }
      listed();
    } catch (e) {
      const error = careError(e);
      // an upload that arrived while we were asking may have raised it
      if (error.kind === 'region' && await onDoctorList(api, intakeId)) { listed(); return; }
      setState('idle');
      setProblem(error.kind === 'region' ? 'connectDoctor.areaNotAvailable' : careErrorKey(error));
    }
  };

  return (
    <View style={styles.stack}>
      {urgent ? (
        <BotBubble tone="alert">
          <AppText variant="h2" color={colors.danger} accessibilityRole="header">{t('urgent.title')}</AppText>
        </BotBubble>
      ) : null}
      <Button label={`${t('scene.callHelp')} · ${t('scene.callHelpSub')}`} icon="call-outline" onPress={() => { void Linking.openURL('tel:1122'); }} />
      {unsentCheckIn ? <BotBubble tone="caution"><AppText variant="body" accessibilityRole="alert">{t('connectDoctor.checkInNotSent')}</AppText></BotBubble> : null}
      {urgent && api && intakeId && !unsentCheckIn && state !== 'sent' ? (
        <Button variant="outline" label={state === 'sending' ? t('care.sending') : t('connectDoctor.send')} disabled={state === 'sending'} onPress={() => { void send(); }} />
      ) : null}
      {state === 'sent' ? <BotBubble><AppText variant="bodyStrong" color={colors.text} accessibilityRole="alert">{t('connectDoctor.sent')}</AppText></BotBubble> : null}
      {problem ? <BotBubble tone="caution"><AppText variant="body" accessibilityRole="alert">{t(problem)}</AppText></BotBubble> : null}
      {/* below the call and the send button: neither ever waits for the list. Not offered for an unsent check-in */}
      {unsentCheckIn ? null : <DoctorList intakeId={intakeId} urgent={urgent} directory={live} onAcknowledged={() => setVersion((v) => v + 1)} />}
      <MyCareThread key={version} api={api} intakeId={intakeId} focused urgent={urgent} />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
