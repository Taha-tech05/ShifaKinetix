// The stage of a static movement (knee, ankle, lower back): the body is still, framed on the region's joint, and the structures that may
// hurt are tinted while the movement is on. The view direction comes from the region's camera preset (the lower back is seen from behind).
// Pure (no React), so it can be tested. Draft, awaiting clinician review.
import { regionCameraPreset, viewFromPreset } from '../components/body3d/cameraRig';
import { meshNamesOfStructuresIn } from '../regions/regionMap';
import { REGIONS } from '../regions/registry';
import type { RegionKey } from '../regions/registry';
import { anchorFor } from '../regions/subregion';
import type { BodySex } from '../regions/types';
import type { StageProps } from '../ui/scene';
import { structureIdsFor } from './regionMovements';
import type { StaticMovement } from './regionMovements';

/** The still body framed on a region, with the given structures tinted. */
export function areaStage(region: RegionKey, side: 'right' | 'left', sex: BodySex, structureIds: string[], id: string,
  levels?: Record<string, 'low' | 'moderate' | 'higher'>, labels?: NonNullable<StageProps['still']>['labels']): StageProps {
  const sided = REGIONS[region].sided;
  const preset = regionCameraPreset(region, side, sex);
  const point = anchorFor(region, sided ? side : null, sex);
  return {
    side,
    paused: true,
    highlightIds: [],
    autoFocus: false,
    still: {
      id,
      focus: { point, zoom: sided ? 2.2 : 1.8, yaw: preset ? viewFromPreset(preset).yaw : 0 },
      tintNames: meshNamesOfStructuresIn(region, structureIds),
      // possible muscles: every one tinted the same, clearly (graded tints left the "low" ones almost invisible on the orange
      // muscle); the level is said in each muscle's label next to the body (Taha's decision, 2026-12-05)
      ...(levels && Object.keys(levels).length > 0 ? { layer: 'muscle' as const, focusTint: structureIds.length > 0 } : {}),
      ...(labels && labels.length > 0 ? { labels } : {}),
    },
  };
}

export function stillStage(m: StaticMovement, side: 'right' | 'left', sex: BodySex, showTint: boolean): StageProps {
  return areaStage(m.region, side, sex, showTint ? structureIdsFor(m, side) : [], m.id);
}
