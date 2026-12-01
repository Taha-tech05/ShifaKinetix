// "Talk to a doctor" inside the assessment's own thread. The emergency call is first and needs nothing else. Then the doctor
// list. A conversation with the doctor opens here only after the server acknowledges the choice, or says the case was sent.
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { MyCareThread } from '../care/MyCareThread';
import { SendCase } from '../care/SendCase';
import { useOpenUploadedIntake } from '../care/useOpenUploadedIntake';
import { Button } from '../components/Button';
import { useRoleApi } from '../server/roleAccess';
import { useT } from '../store/settings';
import type { DoctorDirectory } from './contract';
import { DoctorList } from './doctors/DoctorList';

export function DoctorPanel({ directory }: { directory?: DoctorDirectory }) {
  const t = useT();
  const access = useRoleApi('patient');
  const intakeId = useOpenUploadedIntake();
  const [acknowledged, setAcknowledged] = useState(false);
  const [sent, setSent] = useState(false);
  const onSent = useCallback(() => setSent(true), []);

  return (
    <View style={styles.stack}>
      <Button label={`${t('scene.callHelp')} · ${t('scene.callHelpSub')}`} icon="call-outline" onPress={() => { void Linking.openURL('tel:1122'); }} />
      <SendCase api={access?.api ?? null} intakeId={intakeId} onSent={onSent} />
      <DoctorList intakeId={intakeId} directory={directory} onAcknowledged={() => setAcknowledged(true)} />
      {(acknowledged || sent) && intakeId ? <MyCareThread api={access?.api ?? null} intakeId={intakeId} focused /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
