import { ThreadList } from '../../../doctor/ThreadList';
import { t } from '../../../i18n';
import { DoctorRequired } from '../../../server/doctorAccess';
import { useRoleApi } from '../../../server/roleAccess';
import { ServerScreen } from '../../../server/ServerScreen';

/** /doctor/threads. Only an account the SERVER confirms as a doctor sees anything; everyone else gets nothing and no request is made. */
export default function DoctorThreadsRoute() {
  const doctor = useRoleApi('doctor');
  if (!doctor) return <DoctorRequired title={t('doctorThreads.title')} />;
  return (
    <ServerScreen title={t('doctorThreads.title')}>
      <ThreadList api={doctor.api} />
    </ServerScreen>
  );
}
