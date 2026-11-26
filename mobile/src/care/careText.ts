import type { TKey } from '../i18n';
import type { CareError } from './careError';

/** The translated plain-words sentence for a failed call (the English text inside CareError is only a fallback for logs and tests). */
export function careErrorKey(e: CareError): TKey {
  switch (e.kind) {
    case 'region': return 'care.notAvailable';
    case 'session': return 'care.errSession';
    case 'forbidden': return 'care.errForbidden';
    case 'conflict': return 'care.errConflict';
    case 'invalid': return 'care.errInvalid';
    case 'rate': return 'care.errRate';
    case 'shape': return 'care.errShape';
    default: return 'care.errNetwork';
  }
}
