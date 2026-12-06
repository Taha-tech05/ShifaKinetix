// "Talk to a doctor" inside the assessment's own thread. The emergency call is first and needs nothing else. Then the doctor
// list. The conversation with the doctor is offered only after the server acknowledges the choice, or says the case was sent, and it opens
// on its own page (My Care).
import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { SendCase } from '../care/SendCase';
import { useOpenUploadedIntake } from '../care/useOpenUploadedIntake';
import { Button } from '../components/Button';
import { useRoleApi } from '../server/roleAccess';
import { useT } from '../store/settings';
import type { DoctorDirectory } from './contract';
import { DoctorList } from './doctors/DoctorList';
import { liveDoctorDirectory } from './doctors/liveDirectory';

export function DoctorPanel({ directory }: { directory?: DoctorDirectory }) {
  const t = useT();
  const access = useRoleApi('patient');
  const intakeId = useOpenUploadedIntake();
  const api = access?.api ?? null;
  const live = useMemo(() => (api ? liveDoctorDirectory(api) : undefined), [api]);
  const [acknowledged, setAcknowledged] = useState(false);
  const [sent, setSent] = useState(false);
  const onSent = useCallback(() => setSent(true), []);

  return (
    <View style={styles.stack}>
      <Button label={`${t('scene.callHelp')} · ${t('scene.callHelpSub')}`} icon="call-outline" onPress={() => { void Linking.openURL('tel:1122'); }} />
      <SendCase api={access?.api ?? null} intakeId={intakeId} onSent={onSent} />
      <DoctorList intakeId={intakeId} directory={directory ?? live} onAcknowledged={() => setAcknowledged(true)} />
      {/* the conversation is its own page (My Care), not a block inside the AI assistant's sheet */}
      {(acknowledged || sent) && intakeId ? <Button variant="outline" label={t('care.openConversation')} onPress={() => router.push({ pathname: '/(tabs)/my-care', params: { intake: intakeId } } as never)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
