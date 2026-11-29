import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { MyCareAssessments } from '../../care/MyCareAssessments';
import { Screen } from '../../components/Screen';
import { useServer } from '../../server/connection';
import { DEMO_ACCOUNTS } from '../../server/defaults';
import { useRoleApi } from '../../server/roleAccess';
import { useT } from '../../store/settings';

/** The patient's conversations: the doctor's approved replies, found again after a restart. Polls only while focused. */
export default function MyCare() {
  const t = useT();
  const access = useRoleApi('patient');
  const intakeId = useServer((s) => s.recentIntakeIds[0] ?? null);
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  return (
    <Screen title={t('care.threadTitle')} navSpace>
      {/* keyed by account: nothing listed for one account is ever shown to the next */}
      <MyCareAssessments key={access?.identity.id ?? 'none'} api={access?.api ?? null} recentId={intakeId}
        shared={access?.identity.id === DEMO_ACCOUNTS.patient} focused={focused} />
    </Screen>
  );
}
