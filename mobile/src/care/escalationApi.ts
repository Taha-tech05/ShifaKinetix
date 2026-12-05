// GET /intakes/{id}/escalation: the gate's own reason for a red flag, so "Talk to AI" can say why a doctor is needed.
// A red-flag reason, never a ranking, condition or confidence. An older server or an unexpected shape gives null.
import type { ApiClient } from '../storage/apiClient';
import { hasForbiddenField, isObj, onlyKeys, str } from './strict';

export async function getEscalationReason(api: ApiClient, intakeId: string): Promise<string | null> {
  try {
    const v = await api.call('GET', `/intakes/${encodeURIComponent(intakeId)}/escalation`);
    if (!isObj(v) || hasForbiddenField(v) || !onlyKeys(v, ['reason']) || !(v.reason === null || str(v.reason))) return null;
    return v.reason;
  } catch { return null; }
}
