// "Talk to a doctor" inside the assessment's own thread. The emergency call is first and needs nothing else.
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { MyCareThread } from '../care/MyCareThread';
import { useOpenUploadedIntake } from '../care/useOpenUploadedIntake';
import { Button } from '../components/Button';
import { useRoleApi } from '../server/roleAccess';
import { useT } from '../store/settings';
import { BotBubble } from '../ui/chat';
import { handoffAdapter } from './adapter';
import type { HandoffAdapter, SendResult } from './contract';

export function DoctorPanel({ adapter = handoffAdapter }: { adapter?: HandoffAdapter }) {
  const t = useT();
  const access = useRoleApi('patient');
  const intakeId = useOpenUploadedIntake();
  const [state, setState] = useState<'idle' | 'sending' | SendResult['status']>('idle');

  const send = async () => {
    if (state === 'sending') return;
    setState('sending');
    try {
      // without an assessment the server has confirmed there is nothing to send
      setState(intakeId ? (await adapter.sendAssessment(intakeId)).status : 'not_sent');
    } catch { setState('not_sent'); }
  };

  return (
    <View style={styles.stack}>
      <Button label={`${t('scene.callHelp')} · ${t('scene.callHelpSub')}`} icon="call-outline" onPress={() => { void Linking.openURL('tel:1122'); }} />
      {state === 'acknowledged' ? null : (
        <Button variant="outline" label={t(state === 'sending' ? 'care.sending' : 'handoff.send')} disabled={state === 'sending'} onPress={() => { void send(); }} />
      )}
      {state === 'not_sent' ? <BotBubble tone="caution">{t('handoff.notSent')}</BotBubble> : null}
      {state === 'acknowledged' ? <BotBubble>{t('handoff.sent')}</BotBubble> : null}
      {intakeId ? <MyCareThread api={access?.api ?? null} intakeId={intakeId} focused /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
