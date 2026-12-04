// The AI chat inside the assessment's own thread. Only ever drawn behind SafeGuard (verdict SAFE).
import { AssistantChat } from '../care/AssistantChat';
import { useOpenUploadedIntake } from '../care/useOpenUploadedIntake';
import { useRoleApi } from '../server/roleAccess';
import { useSession } from '../store/session';

export function AiPanel() {
  const access = useRoleApi('patient');
  const regionId = useSession((s) => s.selection?.regionId);
  const routine = useSession((s) => s.gateVerdict === 'SAFE' && s.gateOutput?.level === 'ROUTINE');
  const intakeId = useOpenUploadedIntake();
  if (!routine || intakeId === undefined) return null; // only ROUTINE can enter chat
  return <AssistantChat api={access?.api ?? null} intakeId={intakeId} regionId={regionId} />;
}
