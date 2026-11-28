// The guided movements of a region, for every region the app knows. Draft, awaiting clinician review.
//
//  - shoulder: the six animated movements of movements.ts, unchanged (same objects, same order).
//  - knee, ankle, lumbar: the "static" movements of shared/narrowing_<region>.json (Z3): text, a start position and the structures that
//    may hurt, no animation (a leg rig is phase 2). Only the ones with `inPatientFlow: true` are offered.
//  - every other region: NONE (hard rule: no self-performed movements for neck, chest, abdomen or head/jaw, and the rest have no
//    movement data). An unknown region id gives none either: fail closed.
// The doctor_to_confirm movements (lumbar back arch, bridge, side-lying leg lift) and any straight leg raise are never offered, even if a
// flag in the data were changed by mistake.
import ankleData from '../../../shared/narrowing_ankle.json';
import kneeData from '../../../shared/narrowing_knee.json';
import lumbarData from '../../../shared/narrowing_lumbar.json';
import type { RegionKey } from '../regions/registry';
import { MOVEMENTS } from './movements';
import type { Movement, PainZone } from './movements';

type Localized = { en: string; ur: string; roman: string };

/** A movement shown as text on a still body: no frames, no angles, nothing measured. */
export interface StaticMovement {
  kind: 'static';
  id: string;
  order: number;
  region: RegionKey;
  name: Localized;
  startPosition: Localized;
  instruction: Localized;
  /** Zaid's per-movement safety note (it may add lines such as "hold a wall"). It is shown IN ADDITION to the fixed line, never instead of it. */
  caution: Localized;
  /** Ids of the structures that may hurt, from the region map, for the RIGHT side (see structureIdsFor for the left side). */
  suggestsStructures: string[];
  /** A camera cannot measure these yet: the result's measuredAngle stays null. */
  cameraMeasurable: false;
  /** The places the patient can say it hurt ("Where did you feel it?"), from the same data. */
  pain_zones?: PainZone[];
}

/** The animated shoulder movement keeps its own type; `kind` tells the two apart. */
export type GuidedMovement = (Movement & { kind?: undefined }) | StaticMovement;

interface RawMovement {
  id: string;
  order: number | null;
  inPatientFlow: boolean;
  name: Localized;
  startPosition: Localized;
  instruction: Localized;
  caution: Localized;
  suggestsStructures: string[];
  selfPerform: { proposal: string };
  painZones?: { id: string; labels: Localized; subRegions?: string[]; review: string }[];
}

const SOURCES: Partial<Record<RegionKey, { movements: RawMovement[] }>> = {
  knee: kneeData as unknown as { movements: RawMovement[] },
  ankle: ankleData as unknown as { movements: RawMovement[] },
  lumbar: lumbarData as unknown as { movements: RawMovement[] },
};

/** Ids that must never be offered as a patient movement (an examiner's test, or the doctor has not decided). */
const NEVER = /straight.?leg/i;

const cache = new Map<RegionKey, StaticMovement[]>();

function staticMovements(key: RegionKey): StaticMovement[] {
  const hit = cache.get(key);
  if (hit) return hit;
  const src = SOURCES[key];
  const out: StaticMovement[] = (src?.movements ?? [])
    .filter((m) => m.inPatientFlow === true && m.order !== null && m.selfPerform?.proposal !== 'doctor_to_confirm' && !NEVER.test(m.id))
    .sort((a, b) => (a.order as number) - (b.order as number))
    .map((m) => ({
      kind: 'static' as const,
      id: m.id,
      order: m.order as number,
      region: key,
      name: m.name,
      startPosition: m.startPosition,
      instruction: m.instruction,
      caution: m.caution,
      suggestsStructures: m.suggestsStructures,
      cameraMeasurable: false as const,
      pain_zones: (m.painZones ?? []).map((z) => ({ id: z.id, label: z.labels, review: z.review, ...(z.subRegions ? { subRegions: z.subRegions } : {}) })),
    }));
  cache.set(key, out);
  return out;
}

/**
 * The movements of a region in the order the patient does them. Fail closed: a region with no movement data, a region that must not
 * have self-performed movements, and anything that is not a registry key all give an empty list.
 */
export function movementsFor(key: RegionKey | null | undefined): GuidedMovement[] {
  if (key === 'shoulder') return MOVEMENTS as GuidedMovement[];
  if (key === 'knee' || key === 'ankle' || key === 'lumbar') return staticMovements(key);
  return [];
}

/** One movement of a region by id, or undefined. */
export function guidedMovementById(key: RegionKey | null | undefined, id: string): GuidedMovement | undefined {
  return movementsFor(key).find((m) => m.id === id);
}

/** A movement of ANY region by id (ids are unique across regions): for the chat history, which only has the id. */
export function findGuidedMovement(id: string): GuidedMovement | undefined {
  for (const key of ['shoulder', 'knee', 'ankle', 'lumbar'] as const) {
    const m = guidedMovementById(key, id);
    if (m) return m;
  }
  return undefined;
}

/** The structure ids of a static movement for the chosen side: the data holds the right side ("_right"), the left side is its mirror ("_left"). */
export function structureIdsFor(m: StaticMovement, side: 'right' | 'left'): string[] {
  return side === 'right' ? [...m.suggestsStructures] : m.suggestsStructures.map((id) => id.replace(/_right$/, '_left'));
}

export const isStatic = (m: GuidedMovement): m is StaticMovement => m.kind === 'static';
