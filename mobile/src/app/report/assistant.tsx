import { router } from 'expo-router';
import { AssistantChat } from '../../care/AssistantChat';
import { useOpenUploadedIntake } from '../../care/useOpenUploadedIntake';
import { Screen } from '../../components/Screen';
import { SafeGuard } from '../../flow/SafeGuard';
import { useRoleApi } from '../../server/roleAccess';
import { useSession } from '../../store/session';
import { useT } from '../../store/settings';

/** The AI assistant on the real server chat. Only reachable after the verdict SAFE (SafeGuard). Nothing is invented on the phone. */
export default function Assistant() {
  const t = useT();
  const access = useRoleApi('patient');
  const regionId = useSession((s) => s.selection?.regionId);
  const intakeId = useOpenUploadedIntake();
  return (
    <SafeGuard>
      <Screen title={t('choice.assistant')} onBack={() => router.back()}>
        {intakeId === undefined ? null : <AssistantChat api={access?.api ?? null} intakeId={intakeId} regionId={regionId} />}
      </Screen>
    </SafeGuard>
  );
}
