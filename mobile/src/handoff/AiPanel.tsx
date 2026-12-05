// The AI chat inside the assessment's own thread. Only ever drawn behind SafeGuard (verdict SAFE).
import { useMemo } from 'react';
import { AssistantChat } from '../care/AssistantChat';
import { useOpenUploadedIntake } from '../care/useOpenUploadedIntake';
import { liveInput } from '../flow/live';
import { evaluateLive, followupType } from '../narrowing/live';
import { useRoleApi } from '../server/roleAccess';
import { useSession } from '../store/session';

export function AiPanel() {
  const access = useRoleApi('patient');
  const regionId = useSession((s) => s.selection?.regionId);
  const routine = useSession((s) => s.gateVerdict === 'SAFE' && s.gateOutput?.level === 'ROUTINE');
  const intakeId = useOpenUploadedIntake();
  const saved = useSession((s) => s.liveState);
  // where the structure step ended (joint, bone or nerve): the chat asks that type's follow-up questions first. Without a live run
  // (a direct link) it is evaluated once from the stored answers, as on the result screen.
  const structureType = useMemo(() => {
    if (saved) return followupType(saved);
    const input = liveInput(useSession.getState());
    return input ? followupType(evaluateLive(input)) : null;
  }, [saved]);
  if (!routine || intakeId === undefined) return null; // only ROUTINE can enter chat
  return <AssistantChat api={access?.api ?? null} intakeId={intakeId} regionId={regionId} structureType={structureType} />;
}
