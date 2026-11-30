// Which narrowing a region gets. A_and_B: questions and guided movements. A_only: questions only, with no movement stage.
// It follows from the movement data alone (movement/regionMovements.ts offers movements for the shoulder, knee, ankle and lower
// back only: CLAUDE.md section 1), so there is no second list that could drift.
import { movementsFor } from '../movement/regionMovements';
import type { RegionKey } from '../regions/registry';

export type NarrowingMode = 'A_only' | 'A_and_B';

export const narrowingModeFor = (region: RegionKey | null | undefined): NarrowingMode =>
  (movementsFor(region).length > 0 ? 'A_and_B' : 'A_only');
