import { DoctorPage } from '../../../doctor/DoctorPage';
import { ThreadList } from '../../../doctor/ThreadList';
import { t } from '../../../i18n';
import { DoctorRequired } from '../../../server/doctorAccess';
import { useRoleApi } from '../../../server/roleAccess';

/** /doctor/threads (the Messages tab). Only an account the SERVER confirms as a doctor sees anything; no request is made for anyone else. */
export default function DoctorThreadsRoute() {
  const doctor = useRoleApi('doctor');
  if (!doctor) return <DoctorRequired title={t('doctorThreads.title')} />;
  return (
    <DoctorPage title={t('doctorThreads.title')}>
      <ThreadList api={doctor.api} />
    </DoctorPage>
  );
}
