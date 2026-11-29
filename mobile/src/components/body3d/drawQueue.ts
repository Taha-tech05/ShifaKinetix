// Drawing on the 3D body: touches are queued and only a few are turned into surface hits per frame (picking tests triangles in
// JavaScript). The order is kept, so a stroke end stays after its samples. Pure.
import { SAMPLE_GAP } from '../../trace/state';

export type DrawItem = { kind: 'sample'; x: number; y: number } | { kind: 'end' } | { kind: 'cancel' };

/** The most samples picked in one frame. */
export const SAMPLES_PER_FRAME = 3;
/** The most touches waiting. Beyond it new samples are not queued (stroke ends always are). */
export const MAX_WAITING = 200;

export interface DrawQueue {
  items: DrawItem[];
  last: { x: number; y: number } | null;
}

export const newDrawQueue = (): DrawQueue => ({ items: [], last: null });

/** Adds a touch position, if it is at least SAMPLE_GAP from the last one queued in this stroke. */
export function addSample(q: DrawQueue, x: number, y: number): void {
  if (q.last && Math.hypot(x - q.last.x, y - q.last.y) < SAMPLE_GAP) return;
  if (q.items.length >= MAX_WAITING) return;
  q.last = { x, y };
  q.items.push({ kind: 'sample', x, y });
}

export function endStroke(q: DrawQueue, kind: 'end' | 'cancel'): void {
  q.last = null;
  if (kind === 'cancel') {
    // the waiting samples of the cancelled stroke are dropped with it
    let i = q.items.length;
    while (i > 0 && q.items[i - 1].kind === 'sample') i--;
    q.items.length = i;
  }
  q.items.push({ kind });
}

/** The items for this frame: at most SAMPLES_PER_FRAME samples, with the stroke ends between them. */
export function takeForFrame(q: DrawQueue): DrawItem[] {
  let samples = 0;
  let n = 0;
  while (n < q.items.length) {
    if (q.items[n].kind === 'sample') {
      if (samples === SAMPLES_PER_FRAME) break;
      samples++;
    }
    n++;
  }
  return q.items.splice(0, n);
}
