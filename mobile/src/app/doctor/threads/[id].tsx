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
  // the page does not scroll: the messages do, and the message box stays at the bottom
  return (
    <Screen scroll={false} title={t('doctorThreads.detailTitle')} roleLabel={t('serverUi.roleDoctorChip')} onBack={() => router.back()} compact>
      <ThreadDetail api={doctor.api} id={intakeId} />
    </Screen>
  );
}
