// Pain trace state (docs/trace-and-description-plan.md section 6). Pure. A trace is a record of where the patient says pain travels.
// It never affects the safety gate or any care level, and unknown stays unknown: a missing or unfinished trace never means "no
// radiation". Local only: nothing here is uploaded. Draft, awaiting clinician review.
import type { BodySex, Point3D } from '../regions/types';
import { snapPoint } from './snap';
import type { Candidate, Resolution, Snapped } from './snap';

/** Software limits, to tune. At a limit nothing more is accepted and the patient is told: the end of a path is never silently dropped. */
// `strokes` counts drawn lines (two or more samples); a tap (one sample) has its own limit, so tapping in order is not cut short.
export const LIMITS = { points: 64, strokes: 8, taps: 12, stops: 12 } as const;
/** A new sample at least this far (in screen units) from the last one. */
export const SAMPLE_GAP = 12;

export interface TracePoint extends Snapped {
  seq: number;
  stroke: number;
  x: number;
  y: number;
  z: number;
  meshName: string;
  layer: 'muscle' | 'bone';
}

export interface Stop {
  seq: number;
  stroke: number;
  regionId: string | null;
  subRegionId: string | null;
  zoneId: string | null;
  resolution: Resolution;
  candidates?: Candidate[];
  /** True when the patient picked this area from the possible ones at review. False: they said "Not sure", so it stays unresolved. */
  chosenByPatient?: boolean;
}

export interface PainTrace {
  state: 'answered' | 'unknown';
  inputMethod: 'drag' | 'list' | null;
  bodyModel: BodySex;
  modelVersion: string;
  points: TracePoint[];
  stops: Stop[];
  origin: number | null;
  end: number | null;
}

export type Phase = 'idle' | 'drawing' | 'review' | 'confirmed' | 'unknown';

export interface TraceState {
  phase: Phase;
  inputMethod: 'drag' | 'list' | null;
  points: TracePoint[];
  /** Areas picked from the list, in order (list input stores no points and no mesh names). */
  picks: Candidate[];
  stroke: number;
  /** True while a finger is down: the next sample continues this stroke. */
  open: boolean;
  /** The first stroke of each finger-down gesture. A gesture that leaves the body and comes back has several strokes. */
  gestures: number[];
  /** True from a gesture's first sample until it ends, also while the finger is off the body. */
  active: boolean;
  /** A limit was reached: nothing more is accepted until something is undone. */
  full: boolean;
  /** The patient's answers at review, by the stop's key: an area, or null for "Not sure". */
  choices: Record<string, Candidate | null>;
}

export const EMPTY: TraceState = { phase: 'idle', inputMethod: null, points: [], picks: [], stroke: 0, open: false, gestures: [], active: false,
  full: false, choices: {} };

export type TraceAction =
  /** One surface hit while drawing. `hit` null: the finger left the body, which breaks the stroke. */
  | { type: 'sample'; hit: { point: Point3D; meshName: string; layer: 'muscle' | 'bone' } | null; sex: BodySex }
  | { type: 'strokeEnd' }
  | { type: 'strokeCancel' }
  | { type: 'pick'; area: Candidate }
  | { type: 'undo' }
  | { type: 'clear' }
  | { type: 'cannot' }
  | { type: 'review' }
  | { type: 'adjust' }
  | { type: 'choose'; key: string; area: Candidate | null }
  | { type: 'confirm' };

const areaKey = (c: Candidate) => `${c.regionId}/${c.subRegionId}`;
/** What makes two neighbouring samples the same place. */
const placeKey = (p: Pick<TracePoint, 'regionId' | 'subRegionId' | 'candidates'>) =>
  p.regionId ? `${p.regionId}/${p.subRegionId}` : (p.candidates ?? []).map(areaKey).sort().join('|');

/**
 * The stops of a drawn path, in drawing order. Only consecutive samples of the same place within one stroke merge; a return to an
 * earlier area stays. A sample with no area makes no stop (it stays in the points), so noise cannot fill the stop limit.
 */
export function stopsOf(points: readonly TracePoint[]): Stop[] {
  const stops: Stop[] = [];
  let last = '';
  for (const p of points) {
    if (p.resolution === 'unmapped') continue;
    const key = `${p.stroke}:${placeKey(p)}`;
    if (key === last) continue;
    last = key;
    stops.push({ seq: stops.length, stroke: p.stroke, regionId: p.regionId, subRegionId: p.subRegionId, zoneId: p.zoneId,
      resolution: p.resolution, ...(p.candidates ? { candidates: p.candidates } : {}) });
  }
  return stops;
}

/** How many strokes are taps and how many are drawn lines. */
export function strokeKinds(points: readonly TracePoint[]): { taps: number; drawn: number } {
  const sizes = new Map<number, number>();
  for (const p of points) sizes.set(p.stroke, (sizes.get(p.stroke) ?? 0) + 1);
  const taps = [...sizes.values()].filter((n) => n === 1).length;
  return { taps, drawn: sizes.size - taps };
}

/** Takes away the newest gesture, every piece of it. */
function withoutLastGesture(s: TraceState): TraceState {
  const first = s.gestures[s.gestures.length - 1];
  if (first === undefined) return s;
  const points = s.points.filter((p) => p.stroke < first);
  if (points.length === 0) return EMPTY;
  return { ...s, points, stroke: points[points.length - 1].stroke, gestures: s.gestures.slice(0, -1), open: false, active: false, full: false };
}

const pickStops = (picks: readonly Candidate[]): Stop[] => picks.map((a, seq) => (
  { seq, stroke: 0, regionId: a.regionId, subRegionId: a.subRegionId, zoneId: null, resolution: 'sub_region' as const }));

/** The key of a stop for the patient's choice at review: its place and its position, so an undo cannot move a choice to another stop. */
export const stopKey = (s: Stop) => `${s.seq}:${(s.candidates ?? []).map(areaKey).sort().join('|')}`;

/** The stops as they are now, with the patient's review choices applied. */
export function currentStops(s: TraceState): Stop[] {
  const stops = s.inputMethod === 'list' ? pickStops(s.picks) : stopsOf(s.points);
  return stops.map((stop) => {
    if (stop.resolution !== 'ambiguous') return stop;
    const key = stopKey(stop);
    if (!(key in s.choices)) return stop;
    const area = s.choices[key];
    return area ? { ...stop, regionId: area.regionId, subRegionId: area.subRegionId, chosenByPatient: true } : { ...stop, chosenByPatient: false };
  });
}

/** A path needs two samples on the body, or two picks: one place does not mean "it does not travel". */
export function canReview(s: TraceState): boolean {
  const size = s.inputMethod === 'list' ? s.picks.length : s.points.length;
  return size >= 2 && currentStops(s).length > 0;
}

/** Confirm only once every stop with several possible areas has been answered, with an area or "Not sure". */
export function canConfirm(s: TraceState): boolean {
  return s.phase === 'review' && currentStops(s).every((stop) => stop.resolution !== 'ambiguous' || stop.chosenByPatient !== undefined);
}

export function traceReducer(s: TraceState, a: TraceAction): TraceState {
  const editing = s.phase === 'idle' || s.phase === 'drawing';
  switch (a.type) {
    case 'sample': {
      if (!editing || s.inputMethod === 'list') return s;
      if (a.hit === null) return s.open ? { ...s, open: false } : s;
      if (s.full) return s;
      const stroke = s.open ? s.stroke : s.stroke + 1;
      const point: TracePoint = { ...snapPoint(a.hit.point, a.hit.meshName, a.sex), seq: s.points.length, stroke,
        x: a.hit.point.x, y: a.hit.point.y, z: a.hit.point.z, meshName: a.hit.meshName, layer: a.hit.layer };
      const points = [...s.points, point];
      const kinds = strokeKinds(points);
      if (points.length > LIMITS.points || kinds.drawn > LIMITS.strokes || kinds.taps > LIMITS.taps || stopsOf(points).length > LIMITS.stops) {
        // a line that is one too many leaves nothing behind: its first sample would otherwise stay as a tap nobody made
        if (s.open && kinds.drawn > LIMITS.strokes && s.points.filter((p) => p.stroke === stroke).length === 1) {
          const kept = s.points.filter((p) => p.stroke !== stroke);
          return { ...s, points: kept, stroke: stroke - 1, gestures: s.gestures.filter((g) => g !== stroke), full: true, open: false, active: false };
        }
        return { ...s, full: true, open: false };
      }
      return { ...s, phase: 'drawing', inputMethod: 'drag', points, stroke, open: true,
        gestures: s.active ? s.gestures : [...s.gestures, stroke], active: true };
    }
    case 'strokeEnd':
      return s.open || s.active ? { ...s, open: false, active: false } : s;
    case 'strokeCancel': // a second finger: everything this gesture drew is dropped, also the parts before it left the body
      return s.active ? withoutLastGesture(s) : s;
    case 'pick': {
      if (!editing || s.inputMethod === 'drag') return s;
      if (s.picks.length >= LIMITS.stops) return { ...s, full: true };
      return { ...s, phase: 'drawing', inputMethod: 'list', picks: [...s.picks, a.area] };
    }
    case 'undo': {
      if (!editing) return s;
      if (s.inputMethod === 'list') {
        const picks = s.picks.slice(0, -1);
        return picks.length ? { ...s, picks, full: false } : EMPTY;
      }
      return withoutLastGesture(s);
    }
    case 'clear':
      return EMPTY;
    case 'cannot': // "I can't trace it": unknown, with nothing kept
      return s.phase === 'confirmed' ? s : { ...EMPTY, phase: 'unknown' };
    case 'review':
      return editing && canReview(s) ? { ...s, phase: 'review', open: false, choices: {} } : s;
    case 'adjust':
      return s.phase === 'review' || s.phase === 'confirmed' ? { ...s, phase: 'drawing', choices: {} } : s;
    case 'choose': {
      if (s.phase !== 'review') return s;
      const stop = currentStops(s).find((x) => stopKey(x) === a.key);
      // only one of the stop's own possible areas, or "Not sure"
      if (!stop || (a.area && !(stop.candidates ?? []).some((c) => areaKey(c) === areaKey(a.area as Candidate)))) return s;
      return { ...s, choices: { ...s.choices, [a.key]: a.area } };
    }
    case 'confirm':
      return canConfirm(s) ? { ...s, phase: 'confirmed' } : s;
  }
}

/** What would be saved. Null: not asked or unfinished (the key is then absent, which is not "no radiation"). */
export function traceOf(s: TraceState, bodyModel: BodySex): PainTrace | null {
  const modelVersion = bodyModel === 'female' ? 'body-lite-female' : 'body-lite';
  if (s.phase === 'unknown') return { state: 'unknown', inputMethod: null, bodyModel, modelVersion, points: [], stops: [], origin: null, end: null };
  if (s.phase !== 'confirmed') return null;
  const stops = currentStops(s);
  return { state: 'answered', inputMethod: s.inputMethod, bodyModel, modelVersion, points: s.inputMethod === 'list' ? [] : s.points,
    stops, origin: stops[0]?.seq ?? null, end: stops.at(-1)?.seq ?? null };
}
