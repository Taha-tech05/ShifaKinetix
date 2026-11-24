// The animation clock. It advances the loop fraction and returns nothing but time: it has no access to the camera.
// (Camera state lives in components/body3d/cameraRig.ts and is changed only by the user's touch and by "Reset view".)

/** Playback state, changed by the screen and read every frame. */
export interface AnimControl {
  playing: boolean;
  /** 0.25, 0.5 or 1 for the dev screen; 1 for patients. */
  speed: number;
  /** Set to a loop fraction (0 to 1) to jump there (scrubbing or replay); the scene clears it. */
  seek: number | null;
  /** Current loop fraction, written by the scene. */
  t: number;
  /** Reduce motion: play the loop once, then rest at `holdAt` instead of looping. Unset or false = the normal endless loop. */
  once?: boolean;
  /** The loop fraction to rest at (the end pose of the movement). Used with `once`. */
  holdAt?: number;
}

/** Advance the loop by dt seconds. Returns the new loop fraction (0 to 1). */
export function stepClock(c: AnimControl, dt: number, loopSeconds: number): number {
  if (c.seek !== null) {
    c.t = c.seek;
    c.seek = null;
  } else if (c.playing) {
    const next = c.t + (dt * c.speed) / loopSeconds;
    if (c.once && next >= 1) {
      // one play is done: rest at the end pose, no endless loop
      c.t = c.holdAt ?? 0;
      c.playing = false;
    } else c.t = next % 1;
  }
  return c.t;
}

/**
 * The OS "reduce motion" setting: the loop does not run. The movement rests at its end pose (a Replay still plays it once, on request,
 * and then rests again). Returns the control to use for a movement; pure, so it can be tested.
 */
export function motionControl(c: AnimControl, reduceMotion: boolean, paused: boolean, holdAt: number): void {
  c.holdAt = holdAt;
  c.once = reduceMotion;
  c.playing = !paused && !reduceMotion;
  c.seek = reduceMotion ? holdAt : 0;
}

/** Jump to the start and play (the "Replay" button). */
export function replay(c: AnimControl): void {
  c.seek = 0;
  c.playing = true;
}
