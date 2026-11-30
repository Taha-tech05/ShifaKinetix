// The AI chat inside the assessment's own thread. Only ever drawn behind SafeGuard (verdict SAFE).
import { AssistantChat } from '../care/AssistantChat';
import { useOpenUploadedIntake } from '../care/useOpenUploadedIntake';
import { useRoleApi } from '../server/roleAccess';
import { useSession } from '../store/session';

export function AiPanel() {
  const access = useRoleApi('patient');
  const regionId = useSession((s) => s.selection?.regionId);
  const intakeId = useOpenUploadedIntake();
  if (intakeId === undefined) return null; // still looking: nothing is attached to a guess
  return <AssistantChat api={access?.api ?? null} intakeId={intakeId} regionId={regionId} />;
}
