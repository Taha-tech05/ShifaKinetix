// What this phone knows about an assessment, for the chat and doctor screens. A lookup that fails means "unknown", never a guess.
import { bankFor } from '../gate/evaluate';
import type { GateOutput } from '../gate/evaluate';

/**
 * The region stored on this phone when the assessment was created, to send with typed words. Undefined when the phone cannot tell
 * (not saved here, or saved before regions were stored): the server then keeps the region it already has.
 */
export async function savedIntakeRegion(intakeId: string): Promise<string | undefined> {
  try {
    const store = await (await import('../storage/nativeStore')).openIntakeStore();
    const region = await store.storedRegion(intakeId);
    return region && bankFor(region) ? region : undefined;
  } catch { return undefined; }
}

/** The care level from the gate saved on this phone, for the message box (no box at EMERGENCY). Null when it cannot be read. */
export async function savedIntakeLevel(intakeId: string): Promise<GateOutput['level']> {
  try {
    const store = await (await import('../storage/nativeStore')).openIntakeStore();
    const gate = await store.savedGate(intakeId);
    return gate.level ?? null;
  } catch { return null; }
}

/** The assessment that is open on this phone now, or null when none is open or the phone cannot tell. */
export async function openAssessmentId(): Promise<string | null> {
  try { return (await (await import('../gate/safetySession')).openSafetySession()).activeId; } catch { return null; }
}

/** True only when this phone saved the assessment itself (the shared demo account lists other phones' assessments too). */
export async function savedOnThisPhone(intakeId: string): Promise<boolean> {
  try {
    const store = await (await import('../storage/nativeStore')).openIntakeStore();
    return (await store.storedRegion(intakeId)) !== null;
  } catch { return false; }
}
