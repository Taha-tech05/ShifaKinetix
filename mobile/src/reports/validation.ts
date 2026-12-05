import { FIELD_KEYS } from '../description/contract';
import type { GateOutput } from '../gate/evaluate';
import type { DoctorReport } from './doctorReport';
import type { PainTrace } from '../trace/state';

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string';
const LEVELS = ['EMERGENCY', 'URGENT', 'SOON', 'ROUTINE'];
const points = (r: Record<string, unknown>) => typeof r.points === 'number' && Number.isFinite(r.points);
/** A gate output (contract v2). SAFE may list weighted signs (with points) for its SOON level, never a stop or a missing answer. */
export function validGate(v: unknown): v is GateOutput {
  return record(v) && ['SAFE', 'CLARIFY', 'RED_FLAG'].includes(v.verdict as string)
    && (v.level === undefined || v.level === null || LEVELS.includes(v.level as string))
    && Array.isArray(v.firedRules) && v.firedRules.every((r: unknown) => record(r)
      && text(r.ruleId) && text(r.reason) && text(r.source)
      && Array.isArray(r.matchedAnswers) && r.matchedAnswers.every(text)
      && (r.points === undefined || points(r)) && (r.level === undefined || LEVELS.includes(r.level as string)))
    && (v.verdict !== 'SAFE' || v.firedRules.every((r) => record(r) && points(r) && r.level === undefined));
}
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(text);
const onlyKeys = (r: Record<string, unknown>, keys: string[]) => Object.keys(r).every((k) => keys.includes(k));
const DOCTOR_KEYS = ['audience', 'label', 'intakeId', 'region', 'facts', 'gate', 'differential', 'banner', 'downstream', 'narrowing', 'selection', 'painTrace',
  'muscleNote', 'movementsNotUsed', 'writeUpBy', 'evidence', 'description', 'lateHits', 'aiChat'];
const ITEM_KEYS = ['condition', 'reason', 'source', 'conditionId', 'rank', 'flagged', 'score', 'matchedFacts', 'contradictedFacts',
  'unknownFacts', 'rankRationale', 'label'];
const DOWNSTREAM = ['ranked', 'blocked_by_gate', 'no_condition_table'];
const opt = (v: unknown, ok: (x: unknown) => boolean) => v === undefined || ok(v);
const validItem = (d: unknown) => record(d) && onlyKeys(d, ITEM_KEYS) && text(d.condition) && text(d.reason) && text(d.source)
  && opt(d.conditionId, text) && opt(d.rank, (x) => typeof x === 'number' && Number.isFinite(x)) && opt(d.flagged, (x) => typeof x === 'boolean')
  && opt(d.score, (x) => typeof x === 'number' && Number.isFinite(x)) && opt(d.matchedFacts, strings) && opt(d.contradictedFacts, strings)
  && opt(d.unknownFacts, strings) && opt(d.rankRationale, text) && opt(d.label, text);
const validNarrowing = (n: unknown) => record(n) && onlyKeys(n, ['candidates', 'cluster']) && typeof n.cluster === 'boolean'
  && Array.isArray(n.candidates) && n.candidates.every((c: unknown) => record(c) && onlyKeys(c, ['muscleId', 'confidence', 'reason'])
    && text(c.muscleId) && typeof c.confidence === 'number' && Number.isFinite(c.confidence) && text(c.reason));
const validEvidence = (e: unknown) => record(e) && onlyKeys(e, ['label', 'attribution', 'items']) && text(e.label) && strings(e.attribution)
  && Array.isArray(e.items) && e.items.every((i: unknown) => record(i) && onlyKeys(i, ['conditionId', 'passages']) && text(i.conditionId)
    && Array.isArray(i.passages) && i.passages.every((p: unknown) => record(p) && onlyKeys(p, ['chunkId', 'title', 'source', 'quote'])
      && text(p.chunkId) && text(p.title) && text(p.source) && text(p.quote)));
const oneOf = (v: unknown, allowed: readonly string[]) => text(v) && allowed.includes(v);
const textOrNull = (v: unknown) => v === null || text(v);
const exactKeys = (r: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(r).length === keys.length && keys.every((k) => k in r);
/** A check that did not run must carry no hit lists at all: an empty list there would read as "nothing found". */
const validCheck = (c: unknown) => record(c) && (c.status === 'run'
  ? exactKeys(c, ['status', 'hitQuestionIds', 'unmappedTopicIds']) && strings(c.hitQuestionIds) && strings(c.unmappedTopicIds)
  : oneOf(c.status, ['unavailable', 'not_needed']) && exactKeys(c, ['status']));
/** Unknown carries no values, and confirmed carries at least one. */
const validField = (f: unknown) => record(f) && exactKeys(f, ['state', 'values']) && strings(f.values)
  && (f.state === 'unknown' ? f.values.length === 0 : f.state === 'confirmed' && f.values.length > 0);
const DESCRIPTION_KEYS = ['source', 'rawText', 'language', 'translation', 'localCheck', 'serverOriginalCheck',
  'serverTranslationCheck', 'hitQuestionIds', 'unmappedTopicIds', 'coverage', 'fields', 'consent'];
const validDescription = (d: unknown) => record(d) && exactKeys(d, DESCRIPTION_KEYS) && d.source === 'typed-description'
  && text(d.rawText) && oneOf(d.language, ['en', 'ur', 'roman', 'unknown']) && textOrNull(d.translation)
  && validCheck(d.localCheck) && validCheck(d.serverOriginalCheck) && validCheck(d.serverTranslationCheck)
  && strings(d.hitQuestionIds) && strings(d.unmappedTopicIds) && oneOf(d.coverage, ['universal_only', 'universal_and_region'])
  && record(d.fields) && exactKeys(d.fields, FIELD_KEYS) && Object.values(d.fields).every(validField)
  && record(d.consent) && exactKeys(d.consent, ['version', 'agreedAt']) && text(d.consent.version) && text(d.consent.agreedAt);
/** The patient's AI chat before a doctor was asked: exactly these keys per message, oldest first. */
const validAiChat = (v: unknown) => Array.isArray(v) && v.every((m: unknown) => record(m) && exactKeys(m, ['role', 'kind', 'text', 'at'])
  && oneOf(m.role, ['patient', 'assistant']) && text(m.kind) && typeof m.text === 'string' && text(m.at));
const validLateHits = (v: unknown) => Array.isArray(v) && v.every((h: unknown) => record(h)
  && exactKeys(h, ['topicId', 'questionId', 'phraseEntryId', 'language', 'foundBy', 'detectedAt', 'reportedByPhone', 'questionStatus'])
  && text(h.topicId) && textOrNull(h.questionId) && text(h.phraseEntryId) && oneOf(h.language, ['en', 'ur', 'roman'])
  && oneOf(h.foundBy, ['server_original', 'server_translation']) && text(h.detectedAt) && typeof h.reportedByPhone === 'boolean'
  && oneOf(h.questionStatus, ['awaiting_tap', 'tapped_after_detection', 'unmapped']));
/**
 * The doctor report, strict: an unknown key, a wrong audience or label, or a differential from a stopped gate or a region with no
 * condition table makes the whole response invalid. The newer fields (region, downstream, narrowing, write-up, evidence) are optional
 * so an older server still validates.
 */
const validSelection = (s: unknown) => record(s) && onlyKeys(s, ['regionId', 'subRegionId', 'point', 'hitStructure', 'layer'])
  && text(s.regionId) && text(s.subRegionId)
  && (s.point === null || (record(s.point) && onlyKeys(s.point, ['x', 'y', 'z']) && ['x', 'y', 'z'].every((k) => typeof (s.point as Record<string, unknown>)[k] === 'number' && Number.isFinite((s.point as Record<string, unknown>)[k]))))
  && (s.hitStructure === null || (record(s.hitStructure) && onlyKeys(s.hitStructure, ['name', 'meshName', 'kind']) && text(s.hitStructure.name) && text(s.hitStructure.meshName)
    && (s.hitStructure.kind === null || s.hitStructure.kind === 'muscle' || s.hitStructure.kind === 'bone')))
  && (s.layer === null || s.layer === 'muscle' || s.layer === 'bone');
const validTraceCandidate = (v: unknown) => record(v) && exactKeys(v, ['regionId', 'subRegionId']) && text(v.regionId) && text(v.subRegionId);
const tracePlace = (v: unknown) => v === null || text(v) && v.length > 0 && v.length <= 100;
const validTracePoint = (v: unknown) => record(v) && onlyKeys(v, ['seq', 'stroke', 'x', 'y', 'z', 'meshName', 'layer', 'regionId', 'subRegionId', 'zoneId', 'resolution', 'candidates'])
  && Number.isInteger(v.seq) && Number.isInteger(v.stroke) && num(v.x) && num(v.y) && num(v.z)
  && text(v.meshName) && v.meshName.length <= 200 && ['muscle', 'bone'].includes(v.layer as string)
  && tracePlace(v.regionId) && tracePlace(v.subRegionId) && tracePlace(v.zoneId)
  && ['zone', 'sub_region', 'ambiguous', 'unmapped'].includes(v.resolution as string)
  && (v.candidates === undefined || Array.isArray(v.candidates) && v.candidates.length <= 13 && v.candidates.every(validTraceCandidate));
const validTraceStop = (v: unknown) => record(v) && onlyKeys(v, ['seq', 'stroke', 'regionId', 'subRegionId', 'zoneId', 'resolution', 'candidates', 'chosenByPatient'])
  && Number.isInteger(v.seq) && Number.isInteger(v.stroke) && tracePlace(v.regionId) && tracePlace(v.subRegionId) && tracePlace(v.zoneId)
  && ['zone', 'sub_region', 'ambiguous', 'unmapped'].includes(v.resolution as string)
  && (v.candidates === undefined || Array.isArray(v.candidates) && v.candidates.length <= 13 && v.candidates.every(validTraceCandidate))
  && (v.chosenByPatient === undefined || typeof v.chosenByPatient === 'boolean');
function validPainTrace(v: unknown): v is PainTrace {
  if (!record(v) || !exactKeys(v, ['state', 'inputMethod', 'bodyModel', 'modelVersion', 'points', 'stops', 'origin', 'end'])
    || !['answered', 'unknown'].includes(v.state as string) || !['male', 'female'].includes(v.bodyModel as string)
    || v.modelVersion !== (v.bodyModel === 'female' ? 'body-lite-female' : 'body-lite')
    || !Array.isArray(v.points) || v.points.length > 64 || !v.points.every(validTracePoint)
    || !Array.isArray(v.stops) || v.stops.length > 12 || !v.stops.every(validTraceStop)) return false;
  if (v.state === 'unknown') return v.inputMethod === null && v.points.length === 0 && v.stops.length === 0 && v.origin === null && v.end === null;
  return ['drag', 'list'].includes(v.inputMethod as string) && v.stops.length >= 2
    && (v.inputMethod === 'list' ? v.points.length === 0 : v.points.length >= 2)
    && Number.isInteger(v.origin) && v.origin === (v.stops[0] as Record<string, unknown>).seq
    && Number.isInteger(v.end) && v.end === (v.stops[v.stops.length - 1] as Record<string, unknown>).seq;
}
export function validDoctorReport(v: unknown): v is DoctorReport {
  return record(v) && onlyKeys(v, DOCTOR_KEYS) && v.audience === 'doctor' && v.label === 'draft, awaiting clinician review'
    && text(v.intakeId) && validGate(v.gate) && opt(v.region, text)
    && Array.isArray(v.facts) && v.facts.every((f: unknown) => record(f) && text(f.label) && text(f.value))
    && Array.isArray(v.differential) && v.differential.every(validItem)
    && (v.gate.verdict === 'SAFE' || v.differential.length === 0)
    && opt(v.banner, text) && opt(v.downstream, (x) => x === null || DOWNSTREAM.includes(x as string))
    && (v.downstream !== 'no_condition_table' || v.differential.length === 0)
    && (v.downstream !== 'blocked_by_gate' || v.differential.length === 0)
    && opt(v.narrowing, (x) => x === null || validNarrowing(x)) && opt(v.selection, (x) => x === null || validSelection(x))
    && opt(v.painTrace, (x) => x === null || validPainTrace(x)) && opt(v.muscleNote, (x) => x === null || text(x))
    && opt(v.movementsNotUsed, strings) && opt(v.writeUpBy, text) && opt(v.evidence, (x) => x === null || validEvidence(x))
    && opt(v.description, (x) => x === null || validDescription(x)) && opt(v.lateHits, validLateHits)
    && opt(v.aiChat, validAiChat);
}

export interface PatientReport {
  audience: 'patient';
  intakeId: string;
  banner: string;
  talkToDoctor: true;
  status: 'READY' | 'REFER' | 'INCOMPLETE';
  /** READY only. */
  musclesThatMayBeInvolved?: string[];
  cluster?: boolean;
  guidance?: string;
  /** REFER and INCOMPLETE only. */
  message?: string;
}
const PATIENT_KEYS = ['audience', 'intakeId', 'banner', 'talkToDoctor', 'status', 'musclesThatMayBeInvolved', 'cluster', 'guidance', 'message'];
/**
 * The patient report, checked against an allow-list of fields. Anything else (a differential, a condition name, a score, fired
 * rules, a write-up) makes the whole response invalid, so the patient app can neither receive nor show it.
 */
export function validPatientReport(v: unknown): v is PatientReport {
  if (!record(v) || Object.keys(v).some((k) => !PATIENT_KEYS.includes(k))) return false;
  if (v.audience !== 'patient' || !text(v.intakeId) || !text(v.banner) || v.talkToDoctor !== true) return false;
  if (v.status === 'READY') {
    return Array.isArray(v.musclesThatMayBeInvolved) && v.musclesThatMayBeInvolved.every(text)
      && typeof v.cluster === 'boolean' && text(v.guidance) && v.message === undefined;
  }
  if (v.status === 'REFER' || v.status === 'INCOMPLETE') {
    return text(v.message) && v.message.length > 0 && v.musclesThatMayBeInvolved === undefined
      && v.cluster === undefined && v.guidance === undefined;
  }
  return false;
}

export interface AuditTrail {
  intakeId: string;
  /** Registry key for looking up the fixed question wording. Older servers may omit it. */
  region?: string;
  ruleVersion: string;
  gateRuns: { id: number; ts: string; cause: string; verdict: 'SAFE' | 'CLARIFY' | 'RED_FLAG'; firedRules: { ruleId: string; reason: string; source: string }[]; ruleVersion: string }[];
  answerHistory: { seq: number; receivedAt: string; questionId: string; answer: Record<string, unknown>; contentVersion: string; idempotencyKey: string }[];
  contextHistory: { seq: number; receivedAt: string; context: Record<string, unknown>; contentVersion: string; idempotencyKey: string }[];
  doctorActions: { id: number; at: string; doctorId: string; action: string }[];
}
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const list = (v: unknown, each: (item: Record<string, unknown>) => boolean): boolean =>
  Array.isArray(v) && v.every((item: unknown) => record(item) && each(item));
/** The doctor's history of one assessment, checked field by field. Anything unexpected makes the whole response invalid. */
export function validAudit(v: unknown): v is AuditTrail {
  return record(v) && text(v.intakeId) && text(v.ruleVersion) && (v.region === undefined || text(v.region))
    && list(v.gateRuns, (r) => num(r.id) && text(r.ts) && text(r.cause) && ['SAFE', 'CLARIFY', 'RED_FLAG'].includes(r.verdict as string) && text(r.ruleVersion)
      && list(r.firedRules, (f) => text(f.ruleId) && text(f.reason) && text(f.source)))
    && list(v.answerHistory, (a) => num(a.seq) && text(a.receivedAt) && text(a.questionId) && record(a.answer) && text(a.contentVersion) && text(a.idempotencyKey))
    && list(v.contextHistory, (c) => num(c.seq) && text(c.receivedAt) && record(c.context) && text(c.contentVersion) && text(c.idempotencyKey))
    && list(v.doctorActions, (d) => num(d.id) && text(d.at) && text(d.doctorId) && text(d.action));
}
