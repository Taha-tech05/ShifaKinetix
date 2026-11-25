import { useLocalSearchParams } from 'expo-router';
import { ThreadDetail } from '../../../doctor/ThreadDetail';
import { t } from '../../../i18n';
import { DoctorRequired } from '../../../server/doctorAccess';
import { useRoleApi } from '../../../server/roleAccess';
import { ServerScreen } from '../../../server/ServerScreen';

/** /doctor/threads/<intakeId>. Doctor accounts only (confirmed by the SERVER); nothing is requested for anyone else. */
export default function DoctorThreadRoute() {
  const doctor = useRoleApi('doctor');
  const { id } = useLocalSearchParams<{ id: string }>();
  const intakeId = Array.isArray(id) ? id[0] : id;
  if (!doctor || !intakeId) return <DoctorRequired title={t('doctorThreads.detailTitle')} />;
  return (
    <ServerScreen title={t('doctorThreads.detailTitle')}>
      <ThreadDetail api={doctor.api} id={intakeId} />
    </ServerScreen>
  );
}
