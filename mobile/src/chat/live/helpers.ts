import { FREE_TEXT_COMPOSER, FREE_TEXT_ON_RED_FLAG } from '../config';
import { isRegionEnabled } from '../../regions/registry';
import type { ChatQuestion } from '../types';

/**
 * Is the persistent composer shown for this question? Only where the composer flag is on (dev), the question allows free text, and,
 * for a red-flag question, only with FREE_TEXT_ON_RED_FLAG. Pure, so the rule can be tested with the flags set either way.
 * Region guard (fail closed): the chat takes no typed text unless the chosen spot is in an enabled region. `regionId` is required on
 * purpose: no region, an unknown region or a disabled region all return false.
 */
export function composerAllowed(q: ChatQuestion | null | undefined, regionId: string | null | undefined, flags: { composer: boolean; redFlag: boolean } = { composer: FREE_TEXT_COMPOSER, redFlag: FREE_TEXT_ON_RED_FLAG }): boolean {
  if (!isRegionEnabled(regionId)) return false;
  if (!q || !flags.composer || !q.allow_free_text) return false;
  return q.type !== 'red_flag' || flags.redFlag;
}

/**
 * Compact state (the 3D body shows through and the sheet is low): the sheet is at or below its "fit" height, which is at most half the
 * screen. The options, Not sure, SOS and "Talk to a doctor" all stay reachable; only the composer shrinks.
 */
export function isCompact(bodyVisible: boolean, snap: string, sheetHeight: number, screenHeight: number): boolean {
  if (!bodyVisible || snap === 'expanded' || sheetHeight <= 0 || screenHeight <= 0) return false;
  return sheetHeight <= Math.round(screenHeight * 0.5) + 8;
}

/** The rows the list shows. Compact: only the current question (and the typing dots) unless the earlier answers are opened. */
export function selectRows<R extends { key: string }>(rows: R[], compact: boolean, earlierOpen: boolean): R[] {
  if (!compact || earlierOpen) return rows;
  return rows.filter((r) => r.key === 'current' || r.key === 'typing');
}

/** The transcript sits at the bottom of the list (no big empty gap above the options) and grows upwards. */
export const BOTTOM_ANCHOR = { flexGrow: 1, justifyContent: 'flex-end' } as const;

/** Escalation and verdict screens (red flag, unclear) show at once, without the typing dots. Normal questions get the dots. */
export function isImmediate(mode: string): boolean {
  return mode === 'redflag' || mode === 'caution';
}

/** How far the sheet is lifted above the keyboard. iOS does not resize the window, so the sheet is lifted by the keyboard's height; Android resizes the window itself. */
export function composerBottomOffset(os: string, keyboardHeight: number): number {
  return os === 'ios' ? Math.max(0, keyboardHeight) : 0;
}
