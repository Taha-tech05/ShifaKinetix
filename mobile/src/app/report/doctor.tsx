import { router, useLocalSearchParams } from 'expo-router';
import { ConnectDoctor } from '../../care/ConnectDoctor';
import { Screen } from '../../components/Screen';
import { useServer } from '../../server/connection';
import { useRoleApi } from '../../server/roleAccess';
import { useCurrentServerStop } from '../../server/serverStop';
import { useSession } from '../../store/session';
import { useT } from '../../store/settings';

/**
 * Connect to a doctor: reachable from every step, with or without a server. A check-in names the assessment it checked (`intake`),
 * with its own result (`urgent`) and whether it arrived (`checkIn`); the open assessment's verdict then says nothing about it.
 */
export default function Doctor() {
  const t = useT();
  const access = useRoleApi('patient');
  const params = useLocalSearchParams<{ intake?: string; urgent?: string; checkIn?: string }>();
  const recent = useServer((s) => s.recentIntakeIds[0] ?? null);
  const verdict = useSession((s) => s.gateVerdict);
  const serverStop = useCurrentServerStop();
  const named = params.intake || null;
  const urgent = named ? params.urgent === '1' : verdict === 'RED_FLAG' || serverStop?.verdict === 'RED_FLAG';
  return (
    <Screen title={t('choice.doctor')} onBack={() => router.back()}>
      <ConnectDoctor key={named ?? 'latest'} api={access?.api ?? null} intakeId={named ?? recent} urgent={urgent}
        named={!!named} unsentCheckIn={!!named && params.checkIn !== 'sent'} />
    </Screen>
  );
}
