import { copyAnnotation, readAnnotation, type Annotation } from '../chat/annotation';
import { ApiError } from '../storage/apiClient';
import type { ApiClient } from '../storage/apiClient';

/** The doctor's side of the chat threads (docs/api-examples.md). Every response is checked strictly; a malformed one is rejected whole. Message text is never logged. */
export type ThreadStatus = 'open' | 'escalated' | 'doctor_replied';
export const THREAD_STATUSES: readonly ThreadStatus[] = ['open', 'escalated', 'doctor_replied'];
export const PAGE_SIZE = 20;

export interface ThreadSummary { intakeId: string; patientId: string; patientName: string | null; status: ThreadStatus; escalatedAt: string | null; messageCount: number }
export interface ThreadPage { threads: ThreadSummary[]; total: number }
export interface ThreadMessage {
  id: number; role: 'patient' | 'assistant' | 'doctor'; kind: string; text: string; at: string;
  /** A doctor's 3D pins (`meta.annotation`), only on doctor messages; null when there is none or it is malformed. */
  annotation: Annotation | null;
}
export interface Soap { label: string; subjective?: { patientWords?: string[]; note?: string }; objective: string[]; assessment: Record<string, unknown> & { note?: string }; plan: string[]; [k: string]: unknown }
export interface Draft { id: number; version: number; author: string; status: 'draft' | 'edited' | 'approved'; soap: Soap; replyText: string; at: string }
export interface Escalation { verdict: string; level: string; firedRules: string[] }
export interface DifferentialItem { condition: string; reason: string; source: string }
export interface ThreadDetailData {
  thread: { intakeId: string; patientId: string; patientName: string | null; status: ThreadStatus; escalatedAt: string | null; escalation: Escalation | null; createdAt: string };
  messages: ThreadMessage[];
  latestDraft: Draft | null;
  draftHistory: Draft[];
  /** Only present if the server put it in the thread detail. Doctor-only. */
  differential: DifferentialItem[] | null;
}
export interface DraftEdit { baseVersion: number; soap?: Soap; replyText?: string }

const MALFORMED = 'The server answer was not in the expected form, so it is not shown.';
const bad = (): never => { throw new Error(MALFORMED); };
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : bad());
const str = (v: unknown): string => (typeof v === 'string' ? v : bad());
const nstr = (v: unknown): string | null => (v === null || v === undefined ? null : str(v));
const int = (v: unknown): number => (Number.isInteger(v) && (v as number) >= 0 ? v as number : bad());
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : bad());
const strs = (v: unknown): string[] => arr(v).map(str);
const status = (v: unknown): ThreadStatus => (THREAD_STATUSES.includes(v as ThreadStatus) ? v as ThreadStatus : bad());

export function parseSummary(v: unknown): ThreadSummary {
  const o = obj(v);
  return { intakeId: str(o.intakeId), patientId: str(o.patientId), patientName: nstr(o.patientName), status: status(o.status), escalatedAt: nstr(o.escalatedAt), messageCount: int(o.messageCount) };
}
export function parsePage(v: unknown): ThreadPage {
  const o = obj(v);
  return { threads: arr(o.threads).map(parseSummary), total: int(o.total) };
}
function parseSoap(v: unknown): Soap {
  const o = obj(v);
  const assessment = obj(o.assessment);
  if (assessment.note !== undefined) str(assessment.note);
  const subjective = o.subjective === undefined ? undefined : obj(o.subjective);
  if (subjective) { if (subjective.patientWords !== undefined) strs(subjective.patientWords); if (subjective.note !== undefined) str(subjective.note); }
  return { ...o, label: str(o.label), objective: strs(o.objective), assessment, plan: strs(o.plan), ...(subjective ? { subjective } : {}) } as Soap;
}
export function parseDraft(v: unknown): Draft {
  const o = obj(v);
  const s = str(o.status);
  if (!['draft', 'edited', 'approved'].includes(s)) bad();
  const version = int(o.version);
  if (version < 1) bad();
  return { id: int(o.id), version, author: str(o.author), status: s as Draft['status'], soap: parseSoap(o.soap), replyText: str(o.replyText), at: str(o.at) };
}
function parseMessage(v: unknown): ThreadMessage {
  const o = obj(v);
  const role = str(o.role);
  if (!['patient', 'assistant', 'doctor'].includes(role)) bad();
  return { id: int(o.id), role: role as ThreadMessage['role'], kind: str(o.kind), text: str(o.text), at: str(o.at),
    annotation: role === 'doctor' ? readAnnotation(o.meta) : null };
}
function parseEscalation(v: unknown): Escalation | null {
  if (v === null || v === undefined) return null;
  const o = obj(v);
  return { verdict: str(o.verdict), level: str(o.level), firedRules: strs(o.firedRules) };
}
export function parseDetail(v: unknown): ThreadDetailData {
  const o = obj(v);
  const th = obj(o.thread);
  const differential = o.differential === undefined || o.differential === null ? null
    : arr(o.differential).map((d) => { const x = obj(d); return { condition: str(x.condition), reason: str(x.reason), source: str(x.source) }; });
  return {
    thread: { intakeId: str(th.intakeId), patientId: str(th.patientId), patientName: nstr(th.patientName), status: status(th.status), escalatedAt: nstr(th.escalatedAt),
      escalation: parseEscalation(th.escalation), createdAt: str(th.createdAt) },
    messages: arr(o.messages).map(parseMessage),
    latestDraft: o.latestDraft === null || o.latestDraft === undefined ? null : parseDraft(o.latestDraft),
    draftHistory: arr(o.draftHistory).map(parseDraft),
    differential,
  };
}
/** Warnings come as plain sentences (or objects with a message); anything else is rejected. */
export function parseWarnings(v: unknown): string[] {
  if (v === undefined || v === null) return [];
  return arr(v).map((w) => (typeof w === 'string' ? w : str(obj(w).message)));
}

/**
 * The case exists but has no conversation yet: the server keeps a thread only once the patient has used the chat (or the case was
 * escalated), and answers 404 for the thread of any other case. Not an error: the screen shows an empty state.
 */
export class NoConversationError extends Error {
  constructor() { super('This case has no conversation yet.'); this.name = 'NoConversationError'; }
}

type Action = 'list' | 'detail' | 'draft' | 'edit' | 'approve' | 'suggest';
/** Plain-words errors. 401 and 403 come from the shared client already worded; the rest depend on the status. */
export function threadError(e: unknown, action: Action): Error {
  if (e instanceof ApiError) {
    // reading a case's thread: 404 means no conversation exists for it yet (SentCaseDetail reads it the same way)
    if (e.status === 404 && action === 'detail') return new NoConversationError();
    if (e.status === 404) return new Error('This conversation was not found.');
    if (e.status === 409) {
      if (action === 'edit' || action === 'approve') return new Error('Someone else changed this draft; reload');
      if (action === 'draft') return new Error('A new AI draft can only be made once the conversation is escalated.');
      return new Error('The server could not do this now. Reload and try again.');
    }
    if (e.status === 422) return new Error('The server did not accept this request. Check the text and try again.');
    if (e.status === 401) return new Error('Your server session has expired. Sign in again.');
    if (e.status === 403) return new Error('This account is not allowed to see doctor conversations.');
    return new Error('The server could not be reached. Try again later.');
  }
  if (e instanceof Error && /expired|not allowed/i.test(e.message)) return e;
  if (e instanceof Error && e.message === MALFORMED) return e;
  return new Error('Could not reach the server. Try again later.');
}
async function run<T>(action: Action, fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) { throw threadError(e, action); }
}
const enc = encodeURIComponent;

export const threadsApi = {
  list: (api: ApiClient, p: { status?: ThreadStatus; limit?: number; offset?: number } = {}): Promise<ThreadPage> => run('list', async () => {
    const q: string[] = [];
    if (p.status) q.push(`status=${enc(p.status)}`);
    if (p.limit !== undefined) q.push(`limit=${p.limit}`);
    if (p.offset !== undefined) q.push(`offset=${p.offset}`);
    return parsePage(await api.call('GET', `/doctor/threads${q.length ? `?${q.join('&')}` : ''}`));
  }),
  detail: (api: ApiClient, id: string): Promise<ThreadDetailData> => run('detail', async () => {
    const d = parseDetail(await api.call('GET', `/doctor/threads/${enc(id)}`));
    return d.thread.intakeId === id ? d : bad();
  }),
  generateDraft: (api: ApiClient, id: string): Promise<Draft> => run('draft', async () =>
    parseDraft(obj(await api.call('POST', `/doctor/threads/${enc(id)}/draft`, {})).draft)),
  saveEdit: (api: ApiClient, id: string, edit: DraftEdit): Promise<{ draft: Draft; warnings: string[] }> => run('edit', async () => {
    const body: DraftEdit = { baseVersion: edit.baseVersion, ...(edit.soap ? { soap: edit.soap } : {}), ...(edit.replyText !== undefined ? { replyText: edit.replyText } : {}) };
    const o = obj(await api.call('PUT', `/doctor/threads/${enc(id)}/draft`, body));
    return { draft: parseDraft(o.draft), warnings: parseWarnings(o.warnings) };
  }),
  /**
   * The server's AI wording for an escalated case, only when the doctor asks (SHIFA_AI_DRAFT=1 on the server; the safety gate decides and the
   * server's text filter checks it). `text` is the AI note, or null with the reason ('off' = switched off, else why the code-built draft was kept).
   * It creates a new draft version on the server, as the existing route does; nothing reaches the patient.
   */
  suggestPlan: (api: ApiClient, id: string): Promise<{ text: string | null; reason: string }> =>
    api.call('POST', `/doctor/threads/${enc(id)}/suggestion`, {}).then((raw) => {
      const o = obj(raw);
      const by = str(obj(o.suggestion).by);
      const reason = obj(o.suggestion).reason;
      if (by !== 'ai') return { text: null, reason: typeof reason === 'string' ? reason : 'unavailable' };
      const plan = arr(obj(obj(o.draft).soap).plan).map(str);
      const first = plan.find((line) => line.startsWith('AI-generated, not a diagnosis:'));
      return first ? { text: first.replace(/^AI-generated, not a diagnosis:\s*/, '').trim(), reason: 'ai' } : { text: null, reason: 'invalid_output' };
    }).catch((e) => {
      if (e instanceof ApiError && e.code === 'AI_DRAFT_OFF') return { text: null, reason: 'off' };
      if (e instanceof ApiError && e.status === 409) return { text: null, reason: 'not_escalated' };
      throw threadError(e, 'suggest');
    }),
  /** `annotation` (3D pins, Taha's decision 2026-12-05) is sent only when given; its note is the draft's replyText (at most 280 characters). */
  approve: (api: ApiClient, id: string, version: number, annotation?: Annotation): Promise<{ draft: Draft; threadStatus: ThreadStatus }> => run('approve', async () => {
    const o = obj(await api.call('POST', `/doctor/threads/${enc(id)}/approve`, { version, ...(annotation ? { annotation: copyAnnotation(annotation) } : {}) }));
    return { draft: parseDraft(o.draft), threadStatus: status(o.threadStatus) };
  }),
};
