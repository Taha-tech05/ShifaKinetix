// Questions that typed words opened and the patient has not tapped since. While one is open, no screen that needs SAFE is shown
// for that assessment (flow/SafeGuard.tsx). A hold only adds caution: it answers nothing and never changes the gate's result.
// Logged on the phone (storage/intakeStore.ts, append-only) and loaded when the store opens, so it survives Back and a restart.
// Keep this module free of app imports: the storage layer loads it.
import { create } from 'zustand';

/** A hit with no question the patient could tap: nothing releases it, and the fixed "see a doctor now" screen is shown. */
export const UNMAPPED = '';

export const useHolds = create<{ holds: Record<string, string[]> }>(() => ({ holds: {} }));

export function addHolds(intakeId: string, questionIds: readonly string[]): void {
  const holds = useHolds.getState().holds;
  useHolds.setState({ holds: { ...holds, [intakeId]: [...new Set([...(holds[intakeId] ?? []), ...questionIds])] } });
}

/** Only for an answer of this question that has just been saved. An unmapped hit is never released. */
export function releaseHold(intakeId: string, questionId: string): void {
  const holds = useHolds.getState().holds;
  if (questionId === UNMAPPED || !holds[intakeId]?.includes(questionId)) return;
  useHolds.setState({ holds: { ...holds, [intakeId]: holds[intakeId].filter((q) => q !== questionId) } });
}

export const clearHolds = () => useHolds.setState({ holds: {} });
