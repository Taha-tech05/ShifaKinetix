// Pure region guard (no React): the one rule the flow screens, the narrowing step and the dev seed all share.
// A chosen spot in a region that is not enabled can never lead to SAFE-only steps, narrowing or the AI chat.
import { isRegionEnabled } from './registry';

/** The part of a selection the guard needs. */
type HasRegion = { regionId: string } | null | undefined;

/**
 * True when a spot has been chosen and its region is not enabled (unknown ids count as not enabled).
 * No selection yet is NOT blocked here: nothing can be narrowed without a selection, and the flow screens send the patient back to pick one.
 */
export function isSelectionBlocked(selection: HasRegion): boolean {
  return !!selection && !isRegionEnabled(selection.regionId);
}

/** True when the flow may continue past the confirm step for this selection: a spot is chosen and its region is enabled. */
export function isSelectionAllowed(selection: HasRegion): boolean {
  return !!selection && isRegionEnabled(selection.regionId);
}
