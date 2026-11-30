// What the confirmed trace of the open assessment adds to the narrowing, or null. Only the narrowing and fixed guidance read it:
// never the safety check. Kept on the phone: the server takes no trace yet (docs/pending.md SD-8), so a doctor does not see it.
import { sideOfRegion } from '../regions/labels';
import { regionKeyOf } from '../regions/registry';
import { useSession } from '../store/session';
import { mayBeOutside, traceCandidates, traceFlags } from './candidates';
import type { TraceFlag } from './candidates';
import { followUpOrder, inseparable } from './followUp';
import { currentStops } from './state';
import { useTrace } from './store';

export interface TraceEvidence {
  /** The traced muscles of the confirmed region: a set, no order. */
  muscles: string[];
  /** The muscle questions to ask for them. Empty: the region's whole list is asked, as without a trace. */
  questionIds: string[];
  /** Traced muscles that no question can tell apart. */
  clusters: string[][];
  flags: TraceFlag[];
  /** The patient's warning: part of the path is, or may be, outside the chosen area. Not a flag for the doctor. */
  mayBeOutside: boolean;
}

export function currentTraceEvidence(): TraceEvidence | null {
  const trace = useTrace.getState().trace;
  const regionId = useSession.getState().selection?.regionId;
  const key = regionKeyOf(regionId);
  if (trace.phase !== 'confirmed' || !regionId || !key) return null; // unfinished or "I cannot trace it": nothing, never "none"
  const side = sideOfRegion(regionId) ?? 'right';
  const stops = currentStops(trace);
  const muscles = traceCandidates(regionId, stops);
  return { muscles, questionIds: followUpOrder(key, side, muscles), clusters: inseparable(key, side, muscles),
    flags: traceFlags(regionId, stops, muscles), mayBeOutside: mayBeOutside(regionId, stops, trace.points) };
}
