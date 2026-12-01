// "Where did you feel it?". The answer is kept in memory for the screen and saved on the movement result as the optional painZones and
// painZonesState of shared/formats.md v3 (see locationFields). The gate never reads them; the server uses them only to refine the ranking.
import { PAIN_ZONE_STEP } from '../chat/config';
import type { PickResult } from '../components/body3d/Body3D';
import { structuresIn } from '../regions/regionMap';
import { REGIONS, regionIdFor } from '../regions/registry';
import type { RegionKey } from '../regions/registry';
import shoulderZones from '../../../shared/pain_zones_shoulder.json';
import kneeZones from '../../../shared/pain_zones_knee.json';
import ankleZones from '../../../shared/pain_zones_ankle.json';
import lumbarZones from '../../../shared/pain_zones_lumbar.json';
import type { Point3D } from '../regions/types';
import type { Movement, PainZone } from './movements';
import type { Side } from './rig';

export interface PainZoneAnswer {
  /** "unknown" = Not sure / "I can't point to it". The zones are then empty because there is no answer, never because the patient said "nowhere". */
  state: 'answered' | 'unknown';
  /** Zone ids only (never muscle names). May include the region's "elsewhere" id (elsewhereId). */
  zones: string[];
  /** The patient said the pain spreads or travels. */
  spreads?: boolean;
}

const answers = new Map<string, PainZoneAnswer>();

/** Does the zone step come after this feeling? Only for Pain, only when the step is on and the movement has zones in its data. */
export function shouldAskPainZones(m: Pick<Movement, 'pain_zones'>, feelIds: readonly string[], enabled: boolean = PAIN_ZONE_STEP): m is { pain_zones: PainZone[] } {
  return enabled && feelIds.includes('pain') && (m.pain_zones?.length ?? 0) > 0;
}

/** The answer for the chips picked. Nothing picked, or Not sure, is unknown: never an empty "no zone". */
export function painZoneAnswer(ids: readonly string[] | null): PainZoneAnswer {
  return ids && ids.length > 0 ? { state: 'answered', zones: [...ids] } : { state: 'unknown', zones: [] };
}

export function recordPainZones(movementId: string, answer: PainZoneAnswer): void {
  answers.set(movementId, answer);
}

export function painZonesOf(movementId: string): PainZoneAnswer | undefined {
  return answers.get(movementId);
}

const ZONE_LISTS: Partial<Record<RegionKey, { maxZones: number; zones: { id: string }[] }>> = {
  shoulder: shoulderZones, knee: kneeZones, ankle: ankleZones, lumbar: lumbarZones,
};

/**
 * The ids for "it spreads or travels" and "somewhere else". They carry the region's name ("knee.spreads"), except where the region's
 * own list uses ids without one (the shoulder): then they have none either ("spreads"). Agreed by the three owners on 2026-11-30;
 * the ids reach the shared list and shared/formats.md with Zaid's pull request. Until the list holds an id, locationFields leaves
 * it out, as the server would.
 */
const sharedZoneId = (region: string, name: 'spreads' | 'elsewhere'): string => {
  const list = ZONE_LISTS[region as RegionKey];
  return list && list.zones.every((z) => !z.id.includes('.')) ? name : `${region}.${name}`;
};

/**
 * What is saved on the movement result. The server keeps a location only when EVERY id is on the region's closed list, so ids that are not
 * on it are left out here. Nothing left (or Not sure) is "unknown" with no zones: never an answered "nowhere".
 */
export function locationFields(region: string, answer: PainZoneAnswer): { painZones: string[]; painZonesState: 'answered' | 'unknown' } {
  const list = ZONE_LISTS[region as RegionKey];
  const allowed = new Set(list?.zones.map((z) => z.id));
  const ids = answer.state === 'answered' ? [...answer.zones, ...(answer.spreads ? [sharedZoneId(region, 'spreads')] : [])] : [];
  const zones = [...new Set(ids)].filter((id) => allowed.has(id)).slice(0, list?.maxZones ?? 0);
  return zones.length > 0 ? { painZones: zones, painZonesState: 'answered' } : { painZones: [], painZonesState: 'unknown' };
}

/** The side-level region id of a movement's region on a side: "knee_left", or "lumbar" for a midline region. */
export const movedRegionId = (region: string, side: Side): string =>
  REGIONS[region as RegionKey]?.sided === false ? region : regionIdFor(region as RegionKey, side);

/** For tests. */
export function clearPainZones(): void {
  answers.clear();
}

// ---- pointing on the body ----

/** The zone id for a tap outside the region (another shoulder, the neck, the arm, ...). One id per region, for every movement of it. */
export const elsewhereId = (region: string): string => sharedZoneId(region, 'elsewhere');

/** Up to this many points can be given. */
export const MAX_POINTS = 3;

/**
 * Which zone a tap on the body means for this movement, or null when nothing was touched (a miss on the background: nothing is recorded).
 * Uses the existing picker's result: a tap on the moved shoulder resolves to the zone whose subRegions hold the tapped sub-region; anything
 * else (the other side, a zone without a match, another body area) is the region's "elsewhere" id.
 */
export function zoneForPick(m: Pick<Movement, 'region' | 'pain_zones'>, side: Side, r: PickResult): string | null {
  if (r.type === 'none') return null;
  const elsewhere = elsewhereId(m.region);
  if (r.type === 'outOfScope') return elsewhere;
  const s = r.selection;
  if (s.regionId !== movedRegionId(m.region, side)) return elsewhere;
  return (m.pain_zones ?? []).find((z) => z.subRegions?.includes(s.subRegionId))?.id ?? elsewhere;
}

/**
 * Pointing on the body, or the chips? The chips are the fallback: automatically when a screen reader is on (pointing at a 3D body cannot be done
 * with one), when the patient asked for the list, and when the movement's zones do not say which sub-regions they cover.
 */
export function canPinpoint(m: Pick<Movement, 'pain_zones'>, o: { screenReader: boolean; showList: boolean }): boolean {
  return !o.screenReader && !o.showList && !!m.pain_zones?.some((z) => (z.subRegions?.length ?? 0) > 0);
}

/** The meshes to light up for the zones pointed at: every structure of the sub-regions each zone covers, on the moved side. "elsewhere" lights nothing. */
export function zoneMeshNames(m: Pick<Movement, 'region' | 'pain_zones'>, side: Side, zoneIds: readonly string[]): string[] {
  const names = new Set<string>();
  for (const id of zoneIds) {
    const zone = (m.pain_zones ?? []).find((z) => z.id === id);
    for (const sub of zone?.subRegions ?? []) for (const x of structuresIn(movedRegionId(m.region, side), sub)) for (const n of x.structure.meshNames) names.add(n);
  }
  return [...names];
}

/**
 * What the body shows for the pointing step: the zone tint (meshes of every pointed zone, the unconfirmed one included) and a small marker at each
 * tapped point. Nothing once the step is over or when it is not active, so every highlight is cleared when the step ends.
 */
export function pinVisuals(m: Pick<Movement, 'region' | 'pain_zones'>, side: Side, s: PinState, active: boolean): { tintNames: string[]; markers: Point3D[] } {
  if (!active || s.outcome) return { tintNames: [], markers: [] };
  const spots = [...s.points, ...(s.candidate ? [s.candidate] : [])];
  return { tintNames: zoneMeshNames(m, side, spots.map((p) => p.zoneId)), markers: spots.flatMap((p) => (p.point ? [p.point] : [])) };
}

export interface PinPoint {
  zoneId: string;
  /** Model-space point, for the highlighted patch only (not stored anywhere else). Null when the tap was on another body area and has no point. */
  point: Point3D | null;
}

/** The state of the pointing step. `candidate` is the last tap, waiting for Confirm or Adjust: nothing is saved from it until it is confirmed. */
export interface PinState {
  candidate: PinPoint | null;
  points: PinPoint[];
  spreads: boolean;
  /** Set once the step is finished: 'done' (answered) or 'unknown' ("I can't point to it"). The answer is final. */
  outcome: 'done' | 'unknown' | null;
}

export type PinAction =
  | { type: 'tap'; zoneId: string; point: Point3D | null }
  | { type: 'confirm' }
  | { type: 'adjust' }
  | { type: 'spreads' }
  | { type: 'cant' }
  | { type: 'done' };

export const newPin = (): PinState => ({ candidate: null, points: [], spreads: false, outcome: null });

export function pinReduce(s: PinState, a: PinAction): PinState {
  if (s.outcome) return s; // finished: a second tap on Done / the body does nothing
  switch (a.type) {
    case 'tap':
      return s.points.length >= MAX_POINTS ? s : { ...s, candidate: { zoneId: a.zoneId, point: a.point } };
    case 'confirm': {
      if (!s.candidate) return s;
      if (s.points.length >= MAX_POINTS) return { ...s, candidate: null };
      return { ...s, candidate: null, points: [...s.points, s.candidate] };
    }
    case 'adjust':
      return { ...s, candidate: null };
    case 'spreads':
      return s.candidate ? s : { ...s, spreads: !s.spreads };
    case 'cant':
      return { candidate: null, points: [], spreads: false, outcome: 'unknown' };
    case 'done':
      // an unconfirmed tap must be confirmed (or adjusted) first; and there must be something to save
      return s.candidate || (s.points.length === 0 && !s.spreads) ? s : { ...s, outcome: 'done' };
  }
}

/** The answer of a finished pointing step. "I can't point to it" is unknown, never an empty "none". */
export function pinAnswer(s: PinState): PainZoneAnswer | null {
  if (s.outcome === 'unknown') return { state: 'unknown', zones: [] };
  if (s.outcome !== 'done') return null;
  const zones = [...new Set(s.points.map((p) => p.zoneId))];
  return { state: 'answered', zones, ...(s.spreads ? { spreads: true } : {}) };
}
