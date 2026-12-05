import { parseSendState } from '../care/caseSendApi';
import { copyAnnotation, type Annotation } from '../chat/annotation';
import type { CaseSendState } from '../care/caseSendApi';
import type { TKey } from '../i18n';
import { ApiError } from '../storage/apiClient';
import type { ApiClient } from '../storage/apiClient';

/**
 * The doctor's side of sent cases (docs/server-api.md, SD-3). Checked strictly; a malformed answer is rejected whole.
 * The server's `lastGateVerdict` is only the last audit row, not a fresh result, so it is not read or shown.
 */
export interface SentCase extends CaseSendState { patientId: string; patientName: string | null; region: string | null }
export interface SentPage { cases: SentCase[]; total: number }
export const SENT_PAGE = 20;

const bad = (): never => { throw new Error('malformed'); };
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : bad());
const nstr = (v: unknown): string | null => (v === null || typeof v === 'string' ? v : bad());

export function parseSentPage(v: unknown): SentPage {
  const o = obj(v);
  if (!Array.isArray(o.cases) || !Number.isInteger(o.total) || (o.total as number) < 0) bad();
  const cases = (o.cases as unknown[]).map((c) => {
    const x = obj(c);
    if (typeof x.intakeId !== 'string' || typeof x.patientId !== 'string') bad();
    const state = parseSendState({ intakeId: x.intakeId, state: x.state, sentAt: x.sentAt, repliedAt: x.repliedAt }, x.intakeId as string);
    return { ...state, patientId: x.patientId as string, patientName: nstr(x.patientName), region: nstr(x.region) };
  });
  return { cases, total: o.total as number };
}

export async function listSent(api: ApiClient, offset: number): Promise<SentPage> {
  return parseSentPage(await api.call('GET', `/doctor/sent?limit=${SENT_PAGE}&offset=${offset}`));
}

/** The annotation as a clean v2 copy (exactly `pins` and `layer`), only when given. */
const annotated = (annotation?: Annotation) => (annotation ? { annotation: copyAnnotation(annotation) } : {});

/** The first reply. `annotation` (3D pins, Taha's decision 2026-12-05) is sent only when given; the note is `replyText` itself. */
export async function replySent(api: ApiClient, intakeId: string, replyText: string, annotation?: Annotation): Promise<CaseSendState> {
  return parseSendState(await api.call('POST', `/doctor/sent/${encodeURIComponent(intakeId)}/reply`,
    { replyText, ...annotated(annotation) }), intakeId);
}

/**
 * A further reply after the first one. `lastSeenMessageId` is the newest message the doctor has read (the chat page's `lastId`):
 * if the patient wrote since, the server sends nothing (`STALE_THREAD`). Retrying the same request stores nothing twice.
 */
export async function followUpSent(api: ApiClient, intakeId: string, replyText: string, lastSeenMessageId: number,
  annotation?: Annotation): Promise<CaseSendState> {
  return parseSendState(await api.call('POST', `/doctor/sent/${encodeURIComponent(intakeId)}/followups`,
    { replyText, lastSeenMessageId, ...annotated(annotation) }), intakeId);
}

/** Why a reply was not sent, in the app's own words. The server's text and the doctor's words are never echoed. */
export function replyProblem(e: unknown): TKey {
  const code = e instanceof ApiError ? e.code : null;
  if (code === 'REPLY_BLOCKED') return 'sentCases.blocked';
  if (code === 'ALREADY_REPLIED') return 'sentCases.already';
  if (code === 'CASE_ESCALATED') return 'sentCases.escalatedNow';
  if (code === 'ANNOTATION_MALFORMED') return 'uxAnnotateApi.malformed';
  if (code === 'STALE_THREAD') return 'uxAnnotateApi.stale';
  return 'sentCases.replyFailed';
}
