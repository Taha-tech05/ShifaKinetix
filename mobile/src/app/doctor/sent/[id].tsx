import { router, useLocalSearchParams } from 'expo-router';
import { Screen } from '../../../components/Screen';
import { SentCaseDetail } from '../../../doctor/SentCaseDetail';
import { DoctorRequired } from '../../../server/doctorAccess';
import { useRoleApi } from '../../../server/roleAccess';
import { useT } from '../../../store/settings';

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** /doctor/sent/<intakeId>. Doctor accounts only (confirmed by the SERVER); nothing is requested for anyone else. */
export default function DoctorSentCaseRoute() {
  const t = useT();
  const doctor = useRoleApi('doctor');
  const params = useLocalSearchParams<{ id: string; name?: string; region?: string }>();
  const intakeId = one(params.id);
  if (!doctor || !intakeId) return <DoctorRequired title={t('sentCases.title')} />;
  // the page does not scroll: the workspace header is fixed, its tabs scroll, and the message box stays at the bottom
  return (
    <Screen scroll={false} title={t('uxWorkspace.sentTitle')} roleLabel={t('serverUi.roleDoctorChip')} compact>
      <SentCaseDetail api={doctor.api} id={intakeId} name={one(params.name) ?? null} region={one(params.region) ?? null} onBack={() => router.back()} />
    </Screen>
  );
}
