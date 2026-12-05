import type { FollowupType } from '../narrowing/live';
import type { ApiClient } from '../storage/apiClient';
import { readAnnotation, type Annotation } from '../chat/annotation';
import { canCheckLang } from '../description/localDetector';
import { LEGACY_FLOW_REGION, REGION_KEYS, regionKeyOf, type RegionKey } from '../regions/registry';
import { CareError, careError } from './careError';
import { hasForbiddenField, int, isObj, onlyKeys, str } from './strict';

export const AI_LABEL = 'AI-generated, not a diagnosis';
export type ChatLang = 'en' | 'ur' | 'roman';
export type ThreadStatus = 'open' | 'escalated' | 'doctor_replied';
const STATUSES: string[] = ['open', 'escalated', 'doctor_replied'];

export interface ChatReply {
  aiLabel: typeof AI_LABEL;
  threadStatus: ThreadStatus;
  escalated: boolean;
  reply: { text: string; kind: string };
  gate: { verdict: 'RED_FLAG' | 'SAFE' | 'CLARIFY'; level: string | null };
  /** Null when there is no next step, such as the fixed notice on a thread already with the doctor. */
  next: { action: string; questionId?: string; clarification?: boolean; message?: string; wording?: string; type?: 'yes_no' | 'choice'; options?: string[] } | null;
  detected: string[];
}
export interface ChatMessageRow {
  id: number; role: 'patient' | 'assistant' | 'doctor'; kind: string; text: string; at: string; meta: Record<string, unknown>;
  /** A doctor's 3D pins (`meta.annotation`), only on doctor messages; null when there is none or it is malformed. */
  annotation: Annotation | null;
}
export interface DoctorMessaging { canSend: boolean; reason: 'region_not_enabled' | 'case_not_sent' | null }
const MESSAGING_REASONS: (DoctorMessaging['reason'])[] = [null, 'region_not_enabled', 'case_not_sent'];
export interface ChatPage {
  intakeId: string;
  /** Null while nobody has written anything: the assessment has no conversation yet. */
  status: ThreadStatus | null; messages: ChatMessageRow[]; lastId: number; moreAvailable: boolean;
  doctorReplied: boolean; lastDoctorMessageId: number | null; lastDoctorMessageAt: string | null;
  /** Only present when the page was asked for with `include: 'messaging'`. */
  doctorMessaging?: DoctorMessaging;
}

function invalid(): never { throw new CareError('The server answer was not in the expected form, so it is not shown.', 'shape'); }
const path = (intakeId: string) => `/intakes/${encodeURIComponent(intakeId)}/chat`;

/** Strict check of a chat reply. Unknown or ranking-like fields, a wrong label or a missing escalation flag reject it whole. */
export function parseChatReply(v: unknown): ChatReply {
  if (!isObj(v) || hasForbiddenField(v) || !onlyKeys(v, ['aiLabel', 'threadStatus', 'escalated', 'reply', 'gate', 'next', 'detected'])) invalid();
  const { reply, gate, next, detected } = v;
  if (v.aiLabel !== AI_LABEL || !STATUSES.includes(v.threadStatus as string) || typeof v.escalated !== 'boolean') invalid();
  if (!isObj(reply) || !onlyKeys(reply, ['text', 'kind']) || !str(reply.text) || !str(reply.kind)) invalid();
  if (!isObj(gate) || !onlyKeys(gate, ['verdict', 'level']) || !['RED_FLAG', 'SAFE', 'CLARIFY'].includes(gate.verdict as string)
    || !(gate.level === null || str(gate.level))) invalid();
  if (next !== null && (!isObj(next) || !onlyKeys(next, ['action'], ['questionId', 'clarification', 'message', 'wording', 'type', 'options']) || !str(next.action)
    || ('questionId' in next && !str(next.questionId)) || ('clarification' in next && typeof next.clarification !== 'boolean')
    || ('message' in next && !str(next.message)) || ('wording' in next && !str(next.wording))
    || ('type' in next && !['yes_no', 'choice'].includes(next.type as string))
    || ('options' in next && (!Array.isArray(next.options) || !next.options.every(str))))) invalid();
  if (!Array.isArray(detected) || !detected.every(str)) invalid();
  return v as unknown as ChatReply;
}

/** page > messages > message > meta > annotation > pins > pin > point: a doctor's 3D annotation is 7 levels deep. */
const CHAT_PAGE_MAX_DEPTH = 8;

/** Strict check of the conversation page. */
export function parseChatPage(v: unknown): ChatPage {
  if (!isObj(v) || hasForbiddenField(v, 0, [], CHAT_PAGE_MAX_DEPTH) || !onlyKeys(v, ['intakeId', 'status', 'messages', 'lastId', 'moreAvailable', 'doctorReplied', 'lastDoctorMessageId', 'lastDoctorMessageAt'], ['doctorMessaging'])) invalid();
  if (!str(v.intakeId) || !(v.status === null || STATUSES.includes(v.status as string)) || !Array.isArray(v.messages) || !int(v.lastId) || v.lastId < 0
    || typeof v.moreAvailable !== 'boolean' || typeof v.doctorReplied !== 'boolean'
    || !(v.lastDoctorMessageId === null || int(v.lastDoctorMessageId)) || !(v.lastDoctorMessageAt === null || str(v.lastDoctorMessageAt))) invalid();
  if ('doctorMessaging' in v) {
    const m = v.doctorMessaging;
    if (!isObj(m) || !onlyKeys(m, ['canSend', 'reason']) || typeof m.canSend !== 'boolean' || !MESSAGING_REASONS.includes(m.reason as DoctorMessaging['reason'])) invalid();
  }
  for (const m of v.messages) {
    if (!isObj(m) || !onlyKeys(m, ['id', 'role', 'kind', 'text', 'at'], ['meta']) || !int(m.id) || !['patient', 'assistant', 'doctor'].includes(m.role as string)
      || !str(m.kind) || !str(m.text) || !str(m.at) || ('meta' in m && !isObj(m.meta))) invalid();
  }
  return { ...(v as unknown as ChatPage), messages: (v.messages as ChatMessageRow[]).map((m) => ({
    ...m, meta: m.meta ?? {}, annotation: m.role === 'doctor' ? readAnnotation(m.meta) : null })) };
}

/**
 * POST one patient message. The text is sent as typed and never logged. `region` is the assessment's own region (a registry key):
 * the server needs it to create an assessment it does not have yet. Left out when unknown.
 */
export async function sendChat(api: ApiClient, intakeId: string, text: string, lang?: ChatLang, region?: string,
  opts: { to?: 'doctor'; clientMessageId?: string } = {}): Promise<ChatReply> {
  const checkedRegion: RegionKey | null = region
    ? ((REGION_KEYS as readonly string[]).includes(region) ? region as RegionKey : regionKeyOf(region))
    : LEGACY_FLOW_REGION;
  if (!canCheckLang(checkedRegion, lang ?? 'en')) {
    throw new CareError('Typed messages are not available in this app language yet.', 'invalid');
  }
  const body = { text, ...(lang ? { lang } : {}), ...(region ? { region } : {}), ...(opts.to ? { to: opts.to } : {}),
    ...(opts.clientMessageId ? { clientMessageId: opts.clientMessageId } : {}) };
  try { return parseChatReply(await api.call('POST', path(intakeId), body)); } catch (e) { throw careError(e); }
}

export async function sendChatAnswer(api: ApiClient, intakeId: string, questionId: string, value: string, region?: string): Promise<ChatReply> {
  try { return parseChatReply(await api.call('POST', path(intakeId), { questionId, value, ...(region ? { region } : {}) })); }
  catch (e) { throw careError(e); }
}

/** Start the AI chat. `structureType`: where the structure step ended (joint, bone or nerve), so the chat asks its follow-ups first. */
export async function startChat(api: ApiClient, intakeId: string, region?: string, structureType?: FollowupType): Promise<ChatReply> {
  const body = { start: true, ...(region ? { region } : {}), ...(structureType ? { structureType } : {}) };
  try { return parseChatReply(await api.call('POST', path(intakeId), body)); }
  catch (e) { throw careError(e); }
}

/** GET the conversation, or only what is newer than `since`. Keep `lastId` as the next `since`; `moreAvailable` says the page was cut by `limit`. */
export async function getChat(api: ApiClient, intakeId: string, opts: { since?: number; limit?: number; include?: 'messaging' } = {}): Promise<ChatPage> {
  const q: string[] = [];
  if (opts.since !== undefined) { if (!int(opts.since) || opts.since < 0) throw new CareError('Bad page position.', 'invalid'); q.push(`since=${opts.since}`); }
  if (opts.limit !== undefined) { if (!int(opts.limit) || opts.limit < 1 || opts.limit > 500) throw new CareError('Bad page size.', 'invalid'); q.push(`limit=${opts.limit}`); }
  if (opts.include !== undefined) q.push(`include=${opts.include}`);
  try { return parseChatPage(await api.call('GET', path(intakeId) + (q.length ? `?${q.join('&')}` : ''))); } catch (e) { throw careError(e); }
}
