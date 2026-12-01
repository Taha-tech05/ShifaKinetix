// Where the description step sits: only after SAFE, after the pain trace when there is one, and before the usual next step.
import { routeAfterSafe } from '../flow/intake';
import type { IntakeMode } from '../regions/regionMap';

/** On in every build (demo decision of 2026-11-30: no dev-only flags). EXPO_PUBLIC_DESCRIPTION=0 turns it off. */
export const descriptionEnabled = (): boolean => process.env.EXPO_PUBLIC_DESCRIPTION !== '0';

export const afterTrace = (mode: IntakeMode, movementsBlocked: boolean): string =>
  descriptionEnabled() ? '/report/describe' : routeAfterSafe(mode, movementsBlocked);
