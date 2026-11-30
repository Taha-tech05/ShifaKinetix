// May a draft reply be approved from this phone? The server only WARNS when the patient-text filter flags a reply (a drug, a dose,
// a definite diagnosis), and it sends the warnings only when a draft is saved. So Approve fails closed: it is on only for the
// server's own untouched fixed text, or for a version this phone saved and got no warning for. Anything else (edited elsewhere,
// or before the app restarted) must be saved again. The server-side block is still needed (docs/pending.md SD-1).
import type { Draft } from './threadsApi';

export type ApprovalState = 'ok' | 'flagged' | 'unchecked';

const saved = new Map<string, ApprovalState>();
const key = (intakeId: string, version: number) => `${intakeId}:${version}`;

export function recordDraftCheck(intakeId: string, version: number, warnings: readonly string[]): void {
  saved.set(key(intakeId, version), warnings.length > 0 ? 'flagged' : 'ok');
}

export const isFixedDraft = (d: Draft): boolean => d.status === 'draft' && d.author === 'ai' && d.soap.generatedBy === 'code';

export function approvalState(intakeId: string, draft: Draft): ApprovalState {
  return saved.get(key(intakeId, draft.version)) ?? (isFixedDraft(draft) ? 'ok' : 'unchecked');
}

export const resetDraftChecks = () => saved.clear();
