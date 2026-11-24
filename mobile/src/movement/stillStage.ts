// The stage of a static movement (knee, ankle, lower back): the body is still, framed on the region's joint, and the structures that may
// hurt are tinted while the movement is on. The view direction comes from the region's camera preset (the lower back is seen from behind).
// Pure (no React), so it can be tested. Draft, awaiting clinician review.
import { regionCameraPreset, viewFromPreset } from '../components/body3d/cameraRig';
import { meshNamesOfStructuresIn } from '../regions/regionMap';
import { REGIONS } from '../regions/registry';
import { anchorFor } from '../regions/subregion';
import type { BodySex } from '../regions/types';
import type { StageProps } from '../ui/scene';
import { structureIdsFor } from './regionMovements';
import type { StaticMovement } from './regionMovements';

export function stillStage(m: StaticMovement, side: 'right' | 'left', sex: BodySex, showTint: boolean): StageProps {
  const sided = REGIONS[m.region].sided;
  const preset = regionCameraPreset(m.region, side, sex);
  const point = anchorFor(m.region, sided ? side : null, sex);
  return {
    side,
    paused: true,
    highlightIds: [],
    autoFocus: false,
    still: {
      id: m.id,
      focus: { point, zoom: sided ? 2.2 : 1.8, yaw: preset ? viewFromPreset(preset).yaw : 0 },
      tintNames: showTint ? meshNamesOfStructuresIn(m.region, structureIdsFor(m, side)) : [],
    },
  };
}
