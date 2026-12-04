import type { GateOutput } from '../gate/evaluate';
import { bankFor } from '../gate/evaluate';
import { gateRegion } from '../gate/region';
import type { SessionState } from '../store/session';
import type { PainTrace } from '../trace/state';

export type SavedContext = Pick<SessionState, 'mode' | 'selection' | 'answers' | 'movementResults' | 'reaskDone'>
  & Partial<Pick<SessionState, 'history' | 'narrowingTrail'>> & { painTrace?: PainTrace };

/** Raw evidence only: local review tokens never authorize a server follow-up. */
export function uploadContext(saved: SavedContext, clientGate?: GateOutput) {
  if (!saved.selection || !Array.isArray(saved.answers) || !Array.isArray(saved.movementResults)) {
    throw new Error('Invalid context; upload was not queued.');
  }
  // the safety answers of the intake's own bank travel as answer events, not as app answers
  const canonical = new Set((bankFor(gateRegion(saved.selection.regionId))?.questions ?? []).map((q) => q.questionId));
  return {
    regionId: `${saved.selection.regionId}_${saved.selection.subRegionId}`,
    mode: saved.mode,
    selection: saved.selection,
    appAnswers: saved.answers.filter((a) => !canonical.has(a.questionId) && !a.questionId.startsWith('Q_SAFETY_')),
    movements: saved.movementResults,
    ...(saved.painTrace ? { painTrace: saved.painTrace } : {}),
    history: saved.history ?? [],
    narrowingTrail: saved.narrowingTrail ?? [],
    ...(clientGate ? { clientGate } : {}),
  };
}
export type UploadContext = ReturnType<typeof uploadContext>;
