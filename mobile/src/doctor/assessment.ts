import type { NarrowingOutput, SavedSelection } from '../reports/doctorReport';
import { meshNamesOfStructuresIn } from '../regions/regionMap';
import { REGIONS } from '../regions/registry';
import type { RegionKey } from '../regions/registry';
import type { Point3D } from '../regions/types';
import type { Verdict } from '../gate/evaluate';

/** "rotator_cuff" -> "Rotator cuff". */
export const prettyId = (id: string) => id.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

export const regionKeyOf = (region: string | undefined): RegionKey | null => (region && region in REGIONS ? (region as RegionKey) : null);

export interface SelectionFacts {
  side: 'left' | 'right' | null;
  subRegion: string;
  point: Point3D | null;
  hitStructure: string | null;
}
/** What the patient pointed at, read from the saved selection. Nothing is guessed: a part that was not recorded is null. */
export function selectionFacts(sel: SavedSelection | null | undefined): SelectionFacts | null {
  if (!sel) return null;
  const side = /_(left|right)$/.exec(sel.regionId)?.[1] as 'left' | 'right' | undefined;
  return { side: side ?? null, subRegion: sel.subRegionId, point: sel.point, hitStructure: sel.hitStructure?.name ?? null };
}

export interface MuscleRow { rank: number; muscleId: string; name: string; confidence: number; reason: string; group: 'top' | 'other' }
/**
 * The server's own order and scores, only prepared for drawing: the first is "top", the rest "other" (a cluster is one group, all "top").
 * Confidence is clamped to 0..1 for the bar only; it is a matching score, not a probability.
 */
export function muscleRows(narrowing: NarrowingOutput | null | undefined): MuscleRow[] {
  if (!narrowing) return [];
  return narrowing.candidates.map((c, i) => ({
    rank: i + 1, muscleId: c.muscleId, name: prettyId(c.muscleId), reason: c.reason,
    confidence: Math.min(1, Math.max(0, c.confidence)), group: narrowing.cluster || i === 0 ? 'top' : 'other',
  }));
}

export interface HighlightPlan { strong: string[]; light: string[]; markers: Point3D[] }
/**
 * What the compact 3D body shows: the pinned point, the structure the tap hit, and (only when the gate is SAFE) the ranked muscles:
 * the top one (or the whole cluster) strong, the next two lighter. A stopped gate gets the pin and the hit structure only.
 */
export function highlightPlan(region: RegionKey | null, sel: SavedSelection | null | undefined, narrowing: NarrowingOutput | null | undefined, verdict: Verdict): HighlightPlan {
  const rows = verdict === 'SAFE' ? muscleRows(narrowing) : [];
  const names = (ids: string[]) => (region ? meshNamesOfStructuresIn(region, ids) : []);
  const strong = names(rows.filter((r) => r.group === 'top').map((r) => r.muscleId));
  const light = names(rows.filter((r) => r.group === 'other').slice(0, 2).map((r) => r.muscleId));
  if (sel?.hitStructure?.meshName) strong.push(sel.hitStructure.meshName);
  return { strong: [...new Set(strong)], light: [...new Set(light)].filter((n) => !strong.includes(n)), markers: sel?.point ? [sel.point] : [] };
}

/** The note under the legend. Only what the data shows: no ranked muscle at all means narrowing is not finished. */
export type PanelNote = 'urgent' | 'still' | null;
export function panelNote(verdict: Verdict, narrowing: NarrowingOutput | null | undefined): PanelNote {
  if (verdict !== 'SAFE') return 'urgent';
  return muscleRows(narrowing).length === 0 ? 'still' : null;
}
