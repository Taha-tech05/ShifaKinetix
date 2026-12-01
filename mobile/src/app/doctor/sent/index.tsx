import { SentCases } from '../../../doctor/SentCases';
import { DoctorRequired } from '../../../server/doctorAccess';
import { useRoleApi } from '../../../server/roleAccess';
import { ServerScreen } from '../../../server/ServerScreen';
import { useT } from '../../../store/settings';

/** /doctor/sent. Only an account the SERVER confirms as a doctor sees anything; everyone else gets nothing and no request is made. */
export default function DoctorSentRoute() {
  const t = useT();
  const doctor = useRoleApi('doctor');
  if (!doctor) return <DoctorRequired title={t('sentCases.title')} />;
  return (
    <ServerScreen title={t('sentCases.title')}>
      <SentCases api={doctor.api} />
    </ServerScreen>
  );
}
