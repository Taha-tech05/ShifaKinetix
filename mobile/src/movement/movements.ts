// Guided shoulder movements (data in src/data/movements_shoulder.json).
// The numbers are TEST VALUES for checking the animation ("test values, replace with researched data"), not research.
// Patient-facing text stays "draft, awaiting clinician review".
import { getLanguage } from '../i18n';
import type { Language } from '../i18n';
import type { CameraPreset } from '../components/body3d/cameraRig';
import type { SubRegionId } from '../regions/types';
import data from '../data/movements_shoulder.json';

type Localized = { en: string; ur: string; roman: string };
type Range = [number, number];

/** One frame of a movement. t is the fraction of the loop (0 to 1); two equal frames in a row are a hold. */
export interface Frame {
  t: number;
  /** Upper arm angle from the model's rest pose, positive = up, negative = backward. */
  elevation: number;
  /** Direction of elevation: 0 = side, 90 = forward, 30 = scapular plane. */
  plane: number;
  /** Rotation about the upper arm's long axis, positive = external (outward). */
  rotation: number;
  /** Elbow flexion, 0 = straight. */
  elbow: number;
}

export interface ResistArrow {
  segment: 'forearm' | 'hand';
  direction: 'down' | 'inward' | 'toward trunk';
  /** Loop fractions during which the arrow shows. */
  during: [number, number];
}

/** One place the patient can say they felt pain during a movement. Data only: a new zone needs no code. */
export interface PainZone {
  id: string;
  label: Localized;
  /** The picker's shoulder sub-regions a tap on the body counts as this zone (placeholder, awaiting clinician review). Without it the zone is chips-only. */
  subRegions?: SubRegionId[];
  /** Review status, "draft, awaiting clinician review" until a named clinician has checked the zone. */
  review: string;
}

export interface Movement {
  id: string;
  order: number;
  region: string;
  name: Localized;
  view: 'front' | 'side';
  allowed: { elevation?: Range; rotation?: Range; elbow?: Range };
  frames: Frame[];
  loopSeconds: number;
  suggests: string[];
  /** Ids in shared/regions_shoulder.json of the structures named in "suggests" (test values). */
  suggestsStructures: string[];
  resistArrow: ResistArrow | null;
  cameraMeasurable: boolean;
  /** Camera preset for the RIGHT side (position, target, fov, zoom). The left side mirrors x. Placeholder framing. */
  camera: CameraPreset;
  /** Seconds of the move out, the hold at the end pose and the return (the loop is their sum). */
  /** Appendix A ranges, kept where the working ranges (allowed) had to be widened. */
  appendixAllowed?: Movement['allowed'];
  allowedNote?: string;
  /** Draw a thin line along the path of the hand (clarity aid for movements where the arm is hard to follow). */
  trail?: boolean;
  /** Metadata note shown with the movement data (not patient text). */
  movementNote?: string;
  /** Why the angles are what they are, and what a physiotherapist must confirm. */
  kinematicsNote?: string;
  timing?: { outSeconds: number; holdSeconds: number; returnSeconds: number };
  /** Optional zones for the dev-only "Where did you feel it?" step. No zones = the step is skipped for this movement. */
  pain_zones?: PainZone[];
  valuesLabel: string;
  instruction: Localized;
  caution: Localized;
  sources: string[];
  review: string;
}

export const MOVEMENTS = (data.movements as unknown as Movement[]).slice().sort((a, b) => a.order - b.order);
export const MOVEMENTS_LABEL = data.label;
export const VALUES_LABEL = data.valuesLabel;
export const SCAPULA_RULE = data.scapulaRule;
export const DEFAULT_LOOP_SECONDS = data.defaultLoopSeconds;

/** Required caution line, English. Shown on every movement screen. */
export const CAUTION_EN = 'Move only as far as comfortable. Stop if pain is sharp or severe.';

export function localized(text: Localized, lang: Language = getLanguage()): string {
  return text[lang] ?? text.en;
}

/** Problems in the pain zones of a movement (empty = fine): duplicate ids, empty labels, a missing language or review tag. */
export function painZoneProblems(m: Pick<Movement, 'id' | 'pain_zones'>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const z of m.pain_zones ?? []) {
    if (!z.id?.trim()) out.push(`${m.id}: a zone has no id`);
    else if (seen.has(z.id)) out.push(`${m.id}: duplicate zone id ${z.id}`);
    seen.add(z.id);
    for (const lang of ['en', 'ur', 'roman'] as const) if (!z.label?.[lang]?.trim()) out.push(`${m.id}/${z.id}: empty ${lang} label`);
    if (!z.review?.trim()) out.push(`${m.id}/${z.id}: no review status`);
  }
  return out;
}

export function movementById(id: string): Movement | undefined {
  return MOVEMENTS.find((m) => m.id === id);
}

/** Shoulder-blade rotation for an arm elevation: one third of the elevation after the first 30 degrees, 0 below. */
export function scapulaFor(elevation: number): number {
  return elevation > 30 ? (elevation - 30) / 3 : 0;
}

/** Frames (and channels) that fall outside the "allowed" ranges of the movement. Empty when all are inside. */
export function allowedViolations(m: Movement): string[] {
  const out: string[] = [];
  const check = (name: 'elevation' | 'rotation' | 'elbow', f: Frame) => {
    const r = m.allowed[name];
    if (r && (f[name] < r[0] || f[name] > r[1])) out.push(`${name} ${f[name]} at t=${f.t} is outside [${r[0]}, ${r[1]}]`);
  };
  for (const f of m.frames) (['elevation', 'rotation', 'elbow'] as const).forEach((n) => check(n, f));
  return out;
}

export function framesWithinAllowed(m: Movement): boolean {
  return allowedViolations(m).length === 0;
}

// ---- schematic mannequin (fallback) ----
export interface MannequinKeyframe {
  t: number;
  humerusDeg: number;
  elbowDeg: number;
  scapulaDeg: number;
  forearmRotationDeg: number;
}

/** The 2D mannequin only knows arm angle, elbow and a schematic outward swing, so it uses part of each frame. */
export function mannequinKeyframes(m: Movement): MannequinKeyframe[] {
  return m.frames.map((f) => ({
    t: f.t,
    humerusDeg: f.elevation,
    elbowDeg: f.elbow,
    scapulaDeg: scapulaFor(f.elevation),
    forearmRotationDeg: m.id === 'outward_push_elbow_at_side' ? f.rotation : 0,
  }));
}

/** The structures a movement suggests for a side. The data names the right-side structures; the left side uses the matching left ones. */
export function suggestsFor(m: Pick<Movement, 'suggestsStructures'>, side: 'right' | 'left'): string[] {
  return side === 'right' ? m.suggestsStructures : m.suggestsStructures.map((id) => id.replace(/_right$/, '_left'));
}
