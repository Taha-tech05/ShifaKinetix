/** Development-only log lines of the chat (they show in the Metro terminal). Nothing in a release build, nothing patient-related is logged. */
export function chatLog(...parts: (string | number | boolean | null | undefined)[]): void {
  if (typeof __DEV__ !== 'undefined' && __DEV__) console.log('[chat]', ...parts);
}
