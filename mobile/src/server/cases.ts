import type { Verdict } from '../gate/evaluate';
import type { ApiClient } from '../storage/apiClient';
import { listIntakes } from './intakeList';
import type { IntakeSummary } from './intakeList';

/** Names for the three fake cases made by `python -m app.seed_cases`. */
const DEMO_LABELS = new Map([
  ['demo-case-danger', 'Demo case: danger answer (fake)'],
  ['demo-case-safe', 'Demo case: all clear (fake)'],
  ['demo-case-unsure', 'Demo case: not sure (fake)'],
]);

export interface CaseRow {
  id: string;
  label: string;
  region: string;
  createdAt: string;
  /** The server's verdict, or null when the server could not give one (error, timeout, not found). Never treated as safe. */
  verdict: Verdict | null;
  /** The conversation is waiting for a doctor. It stays so even if a later check says SAFE. */
  waiting: boolean;
}
export interface Cases { rows: CaseRow[]; total: number }

/** Urgent first, then not sure, then cases the server could not judge, then cleared ones still waiting for a doctor, then the rest. */
const rank = (r: CaseRow) => (r.verdict === 'RED_FLAG' ? 0 : r.verdict === 'CLARIFY' ? 1 : r.verdict === null ? 2 : r.waiting ? 3 : 4);

const label = (i: IntakeSummary) => DEMO_LABELS.get(i.intakeId) ?? `${i.patientName || 'Patient'} · ${i.region.replace(/_/g, ' ')}`;

/** How many safety checks are asked of the server at once. Software policy, so a long list does not flood a small server. */
export const GATE_CHECKS_AT_ONCE = 4;

/** `work` for every item, at most `limit` at a time, results in the items' order. */
async function inTurns<T, R>(items: readonly T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const n = next++;
      out[n] = await work(items[n]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/**
 * The doctor's cases, from the server's own list (GET /intakes). The verdict is the last gate run the server recorded; the list runs
 * no gate. Where there is none, or a recorded SAFE may be out of date, the server is asked for a fresh one, and a failure stays
 * "unknown", never SAFE.
 */
export async function loadCases(api: ApiClient): Promise<Cases> {
  const { intakes, total } = await listIntakes(api, 'doctor');
  const rows = await inTurns(intakes, GATE_CHECKS_AT_ONCE, async (i): Promise<CaseRow> => {
    let verdict = i.lastGateVerdict;
    // A recorded SAFE for an assessment with a conversation is checked again: chat can hold the result at CLARIFY for a question
    // its words opened without recording that (server/app/chat.py). A fresh gate run applies the hold.
    if (verdict === null || (verdict === 'SAFE' && i.threadStatus !== null)) {
      try { verdict = (await api.gate(i.intakeId)).verdict; } catch { verdict = null; }
    }
    return { id: i.intakeId, label: label(i), region: i.region, createdAt: i.createdAt, verdict, waiting: i.threadStatus === 'escalated' };
  });
  // sort is stable, so cases with the same urgency keep the server's order (newest first)
  return { rows: rows.sort((a, b) => rank(a) - rank(b)), total };
}
