// The description follows pinpointing (and an optional pain trace) before the safety questions.
import type { IntakeMode } from '../regions/regionMap';

/** On in every build (demo decision of 2026-11-30: no dev-only flags). EXPO_PUBLIC_DESCRIPTION=0 turns it off. */
export const descriptionEnabled = (): boolean => process.env.EXPO_PUBLIC_DESCRIPTION !== '0';

export const afterTrace = (_mode: IntakeMode, _movementsBlocked: boolean): string =>
  descriptionEnabled() ? '/report/describe' : '/report/basics';
