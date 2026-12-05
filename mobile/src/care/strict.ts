/** Small strict-validation helpers for server answers the patient sees. Anything unexpected makes the whole answer invalid. */
export const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const str = (v: unknown): v is string => typeof v === 'string';
export const int = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
/** True when the object has exactly these keys: required ones always, optional ones maybe, nothing else. */
export function onlyKeys(o: Record<string, unknown>, required: string[], optional: string[] = []): boolean {
  const keys = Object.keys(o);
  return required.every((k) => k in o) && keys.every((k) => required.includes(k) || optional.includes(k));
}
/** Field names that must never reach a patient: ranking, scores, drafts, conditions. Checked at any depth, on top of the exact key lists. */
const FORBIDDEN = /^(differential|ranked|ranking|rank|score|scores|confidence|draft|drafts|soap|condition|conditions|conditionid|narrowing|candidates|firedrules|matchedfacts|contradictedfacts|unknownfacts|rankrationale|writeup)$/i;
/** Nesting deeper than `maxDepth` counts as forbidden (default 6; the chat page allows 8 for a doctor's 3D annotation in a message). */
export function hasForbiddenField(v: unknown, depth = 0, allow: string[] = [], maxDepth = 6): boolean {
  if (depth > maxDepth) return true;
  if (Array.isArray(v)) return v.some((x) => hasForbiddenField(x, depth + 1, allow, maxDepth));
  if (!isObj(v)) return false;
  return Object.keys(v).some((k) => (!allow.includes(k) && FORBIDDEN.test(k)) || hasForbiddenField(v[k], depth + 1, allow, maxDepth));
}
