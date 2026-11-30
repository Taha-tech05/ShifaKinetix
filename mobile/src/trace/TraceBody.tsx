// The 3D body of the trace step, drawn by the shared scene (ui/SceneHost.tsx). It never selects a spot: the chosen spot of the
// assessment must not change, so taps are ignored and only drawing reaches the trace.
import { useMemo } from 'react';
import { BodyViewer } from '../components/BodyViewer';
import { structuresIn } from '../regions/regionMap';
import type { BodyLayer } from '../regions/types';
import { useSession } from '../store/session';
import { currentStops } from './state';
import { useTrace } from './store';

const ignore = () => undefined;

export function TraceBody({ layer, frameInset, onStatus }: { layer: BodyLayer; frameInset: number; onStatus: (s: 'loading' | 'ready' | 'plain') => void }) {
  const sex = useSession((s) => s.sex) ?? 'male';
  const trace = useTrace((s) => s.trace);
  const drawing = useTrace((s) => s.drawing);
  const turn = useTrace((s) => s.turn);
  const dispatch = useTrace((s) => s.dispatch);
  const setBodyFailed = useTrace((s) => s.setBodyFailed);
  const editing = trace.phase === 'idle' || trace.phase === 'drawing';
  const canDraw = editing && drawing && trace.inputMethod !== 'list';
  const markers = useMemo(() => trace.points.map((p) => ({ x: p.x, y: p.y, z: p.z })), [trace.points]);
  // the patient sees only their path and the tint of the areas it named: no muscle names, no possible-area lists on the body
  const tint = useMemo(() => [...new Set(currentStops(trace).flatMap((s) => (s.regionId && s.subRegionId
    ? structuresIn(s.regionId, s.subRegionId, layer).flatMap((x) => x.structure.meshNames) : [])))], [trace, layer]);

  return (
    <BodyViewer
      bare
      layer={layer}
      frameInset={frameInset}
      highlightNames={[]}
      tintNames={tint}
      markers={markers}
      turn={turn}
      onSelect={ignore}
      onRawPick={ignore}
      onStatus={(status) => {
        setBodyFailed(status === 'plain'); // the plain picker: there is no surface to draw on
        onStatus(status);
      }}
      draw={canDraw ? {
        onSample: (hit) => dispatch({ type: 'sample', hit: hit ? { ...hit, layer } : null, sex }),
        onStrokeEnd: () => dispatch({ type: 'strokeEnd' }),
        onStrokeCancel: () => dispatch({ type: 'strokeCancel' }),
      } : null}
    />
  );
}
