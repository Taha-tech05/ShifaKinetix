import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { MyCareAssessments } from '../../care/MyCareAssessments';
import { PinnedFooter } from '../../care/threadFooter';
import { Screen } from '../../components/Screen';
import { DEMO_ACCOUNTS } from '../../server/defaults';
import { useRoleApi } from '../../server/roleAccess';
import { useT } from '../../store/settings';
import { OfflineBanner } from '../../ui/feedback';

/** The patient's conversations: the doctor's approved replies, found again after a restart. Polls only while focused. */
export default function MyCare() {
  const t = useT();
  const params = useLocalSearchParams<{ intake?: string }>();
  const access = useRoleApi('patient');
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  return (
    <Screen title={t('care.threadTitle')} navSpace footer={<PinnedFooter />} bareFooter>
      <OfflineBanner />
      {/* keyed by account: nothing listed for one account is ever shown to the next */}
      <MyCareAssessments key={access?.identity.id ?? 'none'} api={access?.api ?? null}
        shared={access?.identity.id === DEMO_ACCOUNTS.patient} focused={focused} initialIntakeId={params.intake ?? null} />
    </Screen>
  );
}
