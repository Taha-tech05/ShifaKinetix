import { router } from 'expo-router';
import { ConnectDoctor } from '../../care/ConnectDoctor';
import { Screen } from '../../components/Screen';
import { useServer } from '../../server/connection';
import { useRoleApi } from '../../server/roleAccess';
import { useCurrentServerStop } from '../../server/serverStop';
import { useSession } from '../../store/session';
import { useT } from '../../store/settings';

/** Connect to a doctor: reachable from every step, with or without a server. */
export default function Doctor() {
  const t = useT();
  const access = useRoleApi('patient');
  const intakeId = useServer((s) => s.recentIntakeIds[0] ?? null);
  const verdict = useSession((s) => s.gateVerdict);
  const serverStop = useCurrentServerStop();
  return (
    <Screen title={t('choice.doctor')} onBack={() => router.back()}>
      <ConnectDoctor api={access?.api ?? null} intakeId={intakeId} urgent={verdict === 'RED_FLAG' || serverStop?.verdict === 'RED_FLAG'} />
    </Screen>
  );
}
