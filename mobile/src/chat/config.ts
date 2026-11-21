/**
 * Switches of the chat UI. All of them are presentation only.
 *
 *  - chatUiEnabled(): the new chat in the LIVE flow. Default: on in development (__DEV__), off in release builds (until the manual
 *    checklist is done). EXPO_PUBLIC_CHAT_UI=0 turns it off at once, =1 forces it on. Off = the old UI, unchanged.
 *  - FREE_TEXT_ON_RED_FLAG: free text on red-flag questions. Dev only (__DEV__ and EXPO_PUBLIC_DEV_ANIM=1), off in live builds until the matcher
 *    and a clinician review exist.
 *  - FREE_TEXT_COMPOSER: the persistent "Write in your own words" composer. Dev only for now: there is no matcher yet, so in dev
 *    the text only shows a user bubble and the question is recorded as Not sure (unknown).
 */
/** The dev switch: a development build (__DEV__) AND EXPO_PUBLIC_DEV_ANIM=1. Either one alone is not enough. */
export function devFlag(isDev: boolean, env: string | undefined): boolean {
  return isDev && env === '1';
}
/**
 * Streaming (word by word) of a question. Red-flag questions are never streamed: they appear at once, so the patient can read and answer
 * without waiting. Flip only if the clinical reviewers agree.
 */
export const STREAM_RED_FLAG = false;

const DEV_FLAG = devFlag(typeof __DEV__ !== 'undefined' && __DEV__, process.env.EXPO_PUBLIC_DEV_ANIM);

export const FREE_TEXT_ON_RED_FLAG = DEV_FLAG;
export const FREE_TEXT_COMPOSER = DEV_FLAG;

let forced: boolean | null = null;

export function chatUiEnabled(): boolean {
  if (forced !== null) return forced;
  const env = process.env.EXPO_PUBLIC_CHAT_UI;
  if (env === '1') return true;
  if (env === '0') return false;
  return typeof __DEV__ !== 'undefined' && __DEV__;
}

/** For tests: force the flag on or off (null = back to the normal rule). */
export function forceChatUiForTests(value: boolean | null): void {
  forced = value;
}
