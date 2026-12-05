import { router, useLocalSearchParams } from 'expo-router';
import { Screen } from '../../../components/Screen';
import { ThreadDetail } from '../../../doctor/ThreadDetail';
import { t } from '../../../i18n';
import { DoctorRequired } from '../../../server/doctorAccess';
import { useRoleApi } from '../../../server/roleAccess';

/** /doctor/threads/<intakeId>. Doctor accounts only (confirmed by the SERVER); nothing is requested for anyone else. */
export default function DoctorThreadRoute() {
  const doctor = useRoleApi('doctor');
  const { id } = useLocalSearchParams<{ id: string }>();
  const intakeId = Array.isArray(id) ? id[0] : id;
  if (!doctor || !intakeId) return <DoctorRequired title={t('doctorThreads.detailTitle')} />;
  // the page does not scroll: the workspace header is fixed, its tabs scroll, and the message box stays at the bottom.
  // Back sits in the workspace header (one Back only); the top bar keeps SOS and the role chip.
  return (
    <Screen scroll={false} title={t('doctorThreads.detailTitle')} roleLabel={t('serverUi.roleDoctorChip')} compact>
      <ThreadDetail api={doctor.api} id={intakeId} onBack={() => router.back()} />
    </Screen>
  );
}
