import { router, useLocalSearchParams } from 'expo-router';
import { CheckIn } from '../care/CheckIn';
import { Screen } from '../components/Screen';
import { useServer } from '../server/connection';
import { useRoleApi } from '../server/roleAccess';
import { useT } from '../store/settings';

/** Follow-up check-in, opened from My Care for one assessment. */
export default function CheckInScreen() {
  const t = useT();
  const access = useRoleApi('patient');
  const params = useLocalSearchParams<{ intake?: string; region?: string }>();
  const recent = useServer((s) => s.recentIntakeIds[0] ?? null);
  return (
    <Screen title={t('checkIn.title')} onBack={() => router.back()}>
      <CheckIn api={access?.api ?? null} intakeId={params.intake ?? recent} region={params.region} />
    </Screen>
  );
}
