import { ApiError } from '../storage/apiClient';

export type CareErrorKind = 'region' | 'session' | 'forbidden' | 'conflict' | 'invalid' | 'rate' | 'network' | 'shape';

/** A failed chat or matcher call, in plain words. Never carries what the patient typed. */
export class CareError extends Error {
  constructor(message: string, readonly kind: CareErrorKind, readonly status: number | null = null) { super(message); this.name = 'CareError'; }
}

/** Turns anything a call threw into a CareError with a plain sentence (never logs or echoes text). */
export function careError(e: unknown): CareError {
  if (e instanceof CareError) return e;
  if (e instanceof ApiError) {
    if (e.status === 409 && e.code === 'REGION_NOT_ENABLED') return new CareError('The assistant is not available for this body area yet.', 'region', 409);
    if (e.status === 409) return new CareError('The server could not accept this right now. Please try again.', 'conflict', 409);
    if (e.status === 422) return new CareError('That message could not be sent. Check it is not empty or too long and try again.', 'invalid', 422);
    if (e.status === 429) return new CareError('Too many messages in a short time. Please wait a little and try again.', 'rate', 429);
    return new CareError('The server could not be reached or did not answer. Please try again.', 'network', e.status);
  }
  const m = e instanceof Error ? e.message : '';
  if (/expired/i.test(m)) return new CareError('Your server session has expired. Sign in again.', 'session', 401);
  if (/not allowed/i.test(m)) return new CareError('This account is not allowed to open this conversation.', 'forbidden', 403);
  return new CareError('The server could not be reached or did not answer. Please try again.', 'network');
}
