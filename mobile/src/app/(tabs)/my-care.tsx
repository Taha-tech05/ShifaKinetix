import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { MyCareThread } from '../../care/MyCareThread';
import { Screen } from '../../components/Screen';
import { useServer } from '../../server/connection';
import { useRoleApi } from '../../server/roleAccess';
import { useT } from '../../store/settings';

/** The patient's thread: the doctor's approved replies for the latest assessment sent to the server. Polls only while focused. */
export default function MyCare() {
  const t = useT();
  const access = useRoleApi('patient');
  const intakeId = useServer((s) => s.recentIntakeIds[0] ?? null);
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  return (
    <Screen title={t('care.threadTitle')} navSpace>
      <MyCareThread api={access?.api ?? null} intakeId={intakeId} focused={focused} />
    </Screen>
  );
}
