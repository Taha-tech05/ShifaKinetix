/** Motion constants of the chat UI. Calm: no bounce, no flashing. Only transform and opacity are animated. */

/** The typing dots stay between 300 and 600 ms before a normal question appears. */
export const TYPING_MIN_MS = 300;
export const TYPING_MAX_MS = 600;

/** The assistant's typing dots in the live chat: long enough to be noticed (the live app used 320 ms). */
export const TYPING_UI_MS = 900;

export const ENTER_MS = 260;
export const ENTER_OFFSET = 12;
export const CHIP_FADE_MS = 180;
export const SEND_MORPH_MS = 140;
/** The sent answer lifting out of the message box into the chat: fast. */
export const SEND_FLY_MS = 240;
export const SEND_FLY_RISE = 64;
export const PROGRESS_MS = 450;
export const DOT_PULSE_MS = 480;

/** Spring without overshoot (critically damped or more). */
export const SPRING = { damping: 26, stiffness: 240, mass: 1, overshootClamping: true } as const;

/** Typing delay for a question of this text length, inside the 300-600 ms window. Pure, so it can be tested. */
export function typingDelayMs(textLength: number): number {
  const ms = TYPING_MIN_MS + Math.min(textLength, 150) * 2;
  return Math.max(TYPING_MIN_MS, Math.min(TYPING_MAX_MS, ms));
}

/** With reduce motion every duration is 0 and nothing pulses. */
export function duration(ms: number, reduceMotion: boolean): number {
  return reduceMotion ? 0 : ms;
}
