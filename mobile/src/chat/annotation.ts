// A doctor's 3D annotation attached to a reply (Taha's decisions, 2026-12-05). The doctor pins structures, or marks a spot, on the
// 3D body and writes a short note; the note is the reply text itself (so it passes the same server reply filter), and the pins travel
// as `annotation` beside it. The server checks the shape (server/app/annotation.py, same rules as here) and stores it in the message
// meta as `meta.annotation`. Used on sent-case replies and on approved thread replies.
//
// A pin is either a structure the doctor tapped (a 3D mesh name, shown with a readable name) or a spot (a point on the body, for a
// joint, bone or general zone that is not one mesh). Every pin carries a tag from a fixed list, so the doctor is never forced to say
// "muscle" when the impression is a joint or a nerve. Tags are plain anatomy words: never ranked, scored or diagnosed.

export type AnnotationLayer = 'muscle' | 'bone';
export const PIN_TAGS = ['muscle', 'bone', 'joint', 'tendon', 'ligament', 'nerve', 'area'] as const;
export type PinTag = (typeof PIN_TAGS)[number];

export type AnnotationPin =
  | { kind: 'structure'; id: string; tag: PinTag }
  /** `point` is model space in metres (body 1.7 high); `regionId` is the side-level region the spot is in (e.g. shoulder_right). */
  | { kind: 'spot'; point: [number, number, number]; regionId: string; tag: PinTag };

export interface Annotation {
  /** In the order the doctor placed them: 1..ANNOTATION_MAX_PINS, no two structure pins with the same id. */
  pins: AnnotationPin[];
  /** The layer that was on screen when the doctor sent it. */
  layer: AnnotationLayer;
}

export const ANNOTATION_MAX_PINS = 8;
/** The note is the reply text; kept short so the card stays a card. The server's reply limit still applies. */
export const ANNOTATION_NOTE_MAX = 280;
const ID_RE = /^[A-Za-z0-9_. ()-]{1,80}$/;
const REGION_RE = /^[a-z][a-z_]{1,39}$/;
/** Spots must lie on or near the body: |x|, |z| <= 1 m and 0 <= y <= 2 m. */
const inBody = (p: unknown): p is [number, number, number] =>
  Array.isArray(p) && p.length === 3 && p.every((n) => typeof n === 'number' && Number.isFinite(n))
  && Math.abs(p[0]) <= 1 && p[1] >= 0 && p[1] <= 2 && Math.abs(p[2]) <= 1;

const keysAre = (o: Record<string, unknown>, keys: string) => Object.keys(o).sort().join(',') === keys;

function isPin(x: unknown): x is AnnotationPin {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  const o = x as Record<string, unknown>;
  if (!(PIN_TAGS as readonly unknown[]).includes(o.tag)) return false;
  if (o.kind === 'structure') return keysAre(o, 'id,kind,tag') && typeof o.id === 'string' && ID_RE.test(o.id);
  if (o.kind === 'spot') return keysAre(o, 'kind,point,regionId,tag') && typeof o.regionId === 'string' && REGION_RE.test(o.regionId) && inBody(o.point);
  return false;
}

/** True when `a` is an annotation the server will accept (same checks as server/app/annotation.py). */
export function isValidAnnotation(a: unknown): a is Annotation {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return false;
  const o = a as Record<string, unknown>;
  if (!keysAre(o, 'layer,pins')) return false;
  if (o.layer !== 'muscle' && o.layer !== 'bone') return false;
  const pins = o.pins;
  if (!Array.isArray(pins) || pins.length < 1 || pins.length > ANNOTATION_MAX_PINS || !pins.every(isPin)) return false;
  const ids = (pins as AnnotationPin[]).flatMap((p) => (p.kind === 'structure' ? [p.id] : []));
  return new Set(ids).size === ids.length;
}

const copyPin = (p: AnnotationPin): AnnotationPin =>
  (p.kind === 'structure' ? { kind: 'structure', id: p.id, tag: p.tag } : { kind: 'spot', point: [p.point[0], p.point[1], p.point[2]], regionId: p.regionId, tag: p.tag });

/** A clean copy with exactly the contract's keys (what the app sends). */
export function copyAnnotation(a: Annotation): Annotation {
  return { pins: a.pins.map(copyPin), layer: a.layer };
}

/** The annotation of a chat message, read from its meta; null when there is none or it is malformed (shown as a plain bubble). */
export function readAnnotation(meta: unknown): Annotation | null {
  if (!meta || typeof meta !== 'object') return null;
  const a = (meta as Record<string, unknown>).annotation;
  return isValidAnnotation(a) ? copyAnnotation(a) : null;
}

/** Mesh names of the structure pins (what the 3D body highlights). */
export const structureIdsOf = (a: Annotation): string[] => a.pins.flatMap((p) => (p.kind === 'structure' ? [p.id] : []));
/** Points of the spot pins (what the 3D body marks). */
export const spotPointsOf = (a: Annotation) => a.pins.flatMap((p) => (p.kind === 'spot' ? [{ x: p.point[0], y: p.point[1], z: p.point[2] }] : []));
