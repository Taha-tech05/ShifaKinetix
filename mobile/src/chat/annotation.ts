// A doctor's 3D annotation attached to a reply (Taha's decision, 2026-12-05). The doctor pins structures on the 3D body and writes a
// short note; the note is the reply text itself (so it passes the same server reply filter), and the pinned structures travel as
// `annotation` beside it. The server checks the shape and stores it in the message meta as `meta.annotation`.
// Structure ids are 3D mesh names (what Body3D picks); they are shown with `prettyId` and never ranked, scored or diagnosed.

export type AnnotationLayer = 'muscle' | 'bone';

export interface Annotation {
  /** Mesh names of the pinned structures, in the order the doctor pinned them (1..ANNOTATION_MAX_PINS, no duplicates). */
  structureIds: string[];
  layer: AnnotationLayer;
}

export const ANNOTATION_MAX_PINS = 8;
/** The note is the reply text; kept short so the card stays a card. The server's reply limit still applies. */
export const ANNOTATION_NOTE_MAX = 280;
const ID_RE = /^[A-Za-z0-9_. ()-]{1,80}$/;

/** True when `a` is an annotation the server will accept (same checks as server/app/case_send.py). */
export function isValidAnnotation(a: unknown): a is Annotation {
  if (!a || typeof a !== 'object') return false;
  const o = a as Record<string, unknown>;
  const keys = Object.keys(o).sort().join(',');
  if (keys !== 'layer,structureIds') return false;
  if (o.layer !== 'muscle' && o.layer !== 'bone') return false;
  const ids = o.structureIds;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > ANNOTATION_MAX_PINS) return false;
  if (!ids.every((x) => typeof x === 'string' && ID_RE.test(x))) return false;
  return new Set(ids).size === ids.length;
}

/** The annotation of a chat message, read from its meta; null when there is none or it is malformed (shown as a plain bubble). */
export function readAnnotation(meta: unknown): Annotation | null {
  if (!meta || typeof meta !== 'object') return null;
  const a = (meta as Record<string, unknown>).annotation;
  return isValidAnnotation(a) ? { structureIds: [...a.structureIds], layer: a.layer } : null;
}
