// Draft, awaiting clinician review. See docs/gate-contract.md (v2, weighted triage with linked questions).
import gateRules from '../../../shared/gate_rules.json';
import abdomenRules from '../../../shared/gate_rules_abdomen.json';
import headRules from '../../../shared/gate_rules_head.json';
import calfRules from '../../../shared/gate_rules_calf.json';
import forearmRules from '../../../shared/gate_rules_forearm.json';
import ankleRules from '../../../shared/gate_rules_ankle.json';
import chestRules from '../../../shared/gate_rules_chest.json';
import elbowRules from '../../../shared/gate_rules_elbow.json';
import hipRules from '../../../shared/gate_rules_hip.json';
import kneeRules from '../../../shared/gate_rules_knee.json';
import lumbarRules from '../../../shared/gate_rules_lumbar.json';
import neckRules from '../../../shared/gate_rules_neck.json';
import wristRules from '../../../shared/gate_rules_wrist.json';
import abdomenQuestions from '../../../shared/questions_abdomen.json';
import headQuestions from '../../../shared/questions_head.json';
import calfQuestions from '../../../shared/questions_calf.json';
import forearmQuestions from '../../../shared/questions_forearm.json';
import ankleQuestions from '../../../shared/questions_ankle.json';
import chestQuestions from '../../../shared/questions_chest.json';
import elbowQuestions from '../../../shared/questions_elbow.json';
import hipQuestions from '../../../shared/questions_hip.json';
import kneeQuestions from '../../../shared/questions_knee.json';
import lumbarQuestions from '../../../shared/questions_lumbar.json';
import neckQuestions from '../../../shared/questions_neck.json';
import wristQuestions from '../../../shared/questions_wrist.json';
import questionBank from '../../../shared/questions_shoulder.json';
import universalQuestions from '../../../shared/questions_universal.json';
import universalRules from '../../../shared/gate_rules_universal.json';

export type Verdict = 'RED_FLAG' | 'SAFE' | 'CLARIFY';
/** Care level. RED_FLAG is EMERGENCY or URGENT, SAFE is SOON or ROUTINE, CLARIFY has no level yet. */
export type Level = 'EMERGENCY' | 'URGENT' | 'SOON' | 'ROUTINE';
export type Tier = 'hardStop' | 'gateway' | 'weighted' | 'context';
export type AnswerType = 'yesno' | 'choice' | 'number' | 'duration';
export interface Answer {
  questionId: string;
  type: string;
  value: unknown;
  state: 'answered' | 'unknown';
  clarificationAttempted?: boolean;
}
/** Only this validated subset crosses the clinical evaluator/storage boundary. */
export interface SafetyAnswer extends Answer {
  questionId: string;
  type: AnswerType;
  value: boolean | string | number | null;
  state: 'answered' | 'unknown';
  clarificationAttempted?: boolean;
}
/** One condition on an earlier answer. A clause has exactly one of equals, in, atLeast (optionally with below). */
export interface Clause {
  questionId: string;
  equals?: boolean | string | number;
  in?: (string | number | boolean)[];
  atLeast?: number;
  below?: number;
  /** askWhen only: a "Not sure" to that question also opens this one. */
  orUnknown?: boolean;
}
export interface Question {
  questionId: string;
  type: string;
  tier: Tier;
  wording: string;
  required: boolean;
  askWhen?: Clause[];
  deniedValue?: boolean | string;
  prefillFrom?: { questionId: string; map?: Record<string, string> };
  source: string;
  label: string;
  clarification: string;
  options?: { value: string; label: string }[];
  min?: number;
  max?: number;
  unit?: string;
}
export interface Rule {
  ruleId: string;
  description: string;
  all: Clause[];
  level?: 'EMERGENCY' | 'URGENT';
  points?: number;
  source: string;
  label: string;
}
export interface FiredRule {
  ruleId: string;
  matchedAnswers: string[];
  source: string;
  reason: string;
  /** Hard stops only. */
  level?: 'EMERGENCY' | 'URGENT';
  /** Weighted signals only (half points for an uncertain weighted answer). */
  points?: number;
}
export interface GateOutput {
  verdict: Verdict;
  level: Level | null;
  score: number;
  firedRules: FiredRule[];
}
/** One region's question bank and rule file. Every region uses the same contract and the same evaluator. */
export interface Bank {
  region: string;
  contentVersion: string;
  questions: Question[];
  rules: Rule[];
  thresholds: { SOON: number; URGENT: number };
}
/** A region may override only these text fields of an included universal question or rule. Every safety field comes from the shared block alone. */
const UNIVERSAL_QUESTION_TEXT = ['wording', 'clarification', 'source', 'sourceSection', 'adaptation', 'label'];
const UNIVERSAL_RULE_TEXT = ['description', 'source', 'label'];

/** A bank asks for the shared universal block in a way the contract does not allow. The bank fails to load (fail closed). */
export class UniversalBlockError extends Error {}

type QuestionsDoc = { contentVersion: string; questions: unknown; includes?: unknown; universalText?: unknown };
type RulesDoc = { levels: unknown; rules: unknown; universalRuleText?: unknown };
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const onlyKeysIn = (o: Record<string, unknown>, allowed: string[]) => Object.keys(o).every((k) => allowed.includes(k));

/**
 * The questions and rules of a bank with the shared universal block merged in front of the bank's own (docs/gate-contract.md).
 * `"includes": ["universal"]` takes every universal question; `"universal:breathing"` (ids after a colon, comma separated) takes only those.
 * Must behave exactly like merge_universal in server/app/gate.py: shared/universal_merge_cases.json is checked by both.
 */
export function mergeUniversal(region: string, qDoc: QuestionsDoc, rDoc: RulesDoc, uQ: { questions: unknown }, uR: { rules: unknown }): { questions: Question[]; rules: Rule[] } {
  const own = qDoc.questions as Question[];
  const ownRules = rDoc.rules as Rule[];
  if (qDoc.includes === undefined || qDoc.includes === null) return { questions: own, rules: ownRules };
  const includes = qDoc.includes;
  if (!Array.isArray(includes) || includes.length === 0 || !includes.every((i) => typeof i === 'string')) {
    throw new UniversalBlockError(`${region}: includes must be a non-empty list of strings`);
  }
  const sharedQuestions = uQ.questions as Question[];
  const shared = sharedQuestions.map((q) => q.questionId);
  const wanted = new Set<string>();
  for (const item of includes as string[]) {
    const at = item.indexOf(':');
    const name = at < 0 ? item : item.slice(0, at);
    const ids = at < 0 ? '' : item.slice(at + 1);
    if (name !== 'universal') throw new UniversalBlockError(`${region}: unknown include ${item}`);
    // After a colon every id must be real: an empty one ("universal:" or a stray comma) fails here instead of loading no question.
    const chosen = at < 0 ? shared : ids.split(',');
    for (const id of chosen) {
      if (!shared.includes(id)) throw new UniversalBlockError(`${region}: ${item} names a question the universal block does not have`);
      wanted.add(id);
    }
  }
  const text = qDoc.universalText ?? {};
  const ruleText = rDoc.universalRuleText ?? {};
  if (!isObject(text) || !isObject(ruleText)) throw new UniversalBlockError(`${region}: universalText and universalRuleText must be objects`);
  for (const [id, fields] of Object.entries(text)) {
    if (!wanted.has(id) || !isObject(fields) || !onlyKeysIn(fields, UNIVERSAL_QUESTION_TEXT)) {
      throw new UniversalBlockError(`${region}: universalText for ${id} may only set ${UNIVERSAL_QUESTION_TEXT.join(', ')}`);
    }
  }
  if (own.some((q) => wanted.has(q.questionId))) throw new UniversalBlockError(`${region}: a universal question is also listed in the bank`);
  const mergedQuestions = sharedQuestions.filter((q) => wanted.has(q.questionId)).map((q) => ({ ...q, ...((text as Record<string, object>)[q.questionId] ?? {}) }) as Question);
  const mergedRules: Rule[] = [];
  for (const rule of uR.rules as Rule[]) {
    if (rule.all.every((c) => wanted.has(c.questionId))) {
      const fields = (ruleText as Record<string, unknown>)[rule.ruleId] ?? {};
      if (!isObject(fields) || !onlyKeysIn(fields, UNIVERSAL_RULE_TEXT)) {
        throw new UniversalBlockError(`${region}: universalRuleText for ${rule.ruleId} may only set ${UNIVERSAL_RULE_TEXT.join(', ')}`);
      }
      mergedRules.push({ ...rule, ...fields } as Rule);
    }
  }
  const mergedIds = new Set(mergedRules.map((r) => r.ruleId));
  if (Object.keys(ruleText).some((id) => !mergedIds.has(id))) throw new UniversalBlockError(`${region}: universalRuleText names a rule that is not included`);
  if (ownRules.some((r) => mergedIds.has(r.ruleId))) throw new UniversalBlockError(`${region}: a universal rule is also listed in the bank`);
  return { questions: [...mergedQuestions, ...own], rules: [...mergedRules, ...ownRules] };
}

function makeBank(region: string, qFile: QuestionsDoc, rFile: RulesDoc): Bank {
  const merged = mergeUniversal(region, qFile, rFile, universalQuestions, universalRules);
  return { region, contentVersion: qFile.contentVersion, questions: merged.questions,
    rules: merged.rules, thresholds: rFile.levels as { SOON: number; URGENT: number } };
}
export const SHOULDER: Bank = makeBank('shoulder', questionBank, gateRules);
/** Regions with a safety bank. A region missing here has no guided assessment yet. */
export const BANKS: Record<string, Bank> = {
  shoulder: SHOULDER,
  knee: makeBank('knee', kneeQuestions, kneeRules),
  lumbar: makeBank('lumbar', lumbarQuestions, lumbarRules),
  ankle: makeBank('ankle', ankleQuestions, ankleRules),
  neck: makeBank('neck', neckQuestions, neckRules),
  hip: makeBank('hip', hipQuestions, hipRules),
  elbow: makeBank('elbow', elbowQuestions, elbowRules),
  wrist: makeBank('wrist', wristQuestions, wristRules),
  chest: makeBank('chest', chestQuestions, chestRules),
  abdomen: makeBank('abdomen', abdomenQuestions, abdomenRules),
  calf: makeBank('calf', calfQuestions, calfRules),
  forearm: makeBank('forearm', forearmQuestions, forearmRules),
  head: makeBank('head', headQuestions, headRules),
};

// The shoulder bank under its original names, for existing callers.
export const questions: Question[] = SHOULDER.questions;
export const rules: Rule[] = SHOULDER.rules;
export const THRESHOLDS: { SOON: number; URGENT: number } = SHOULDER.thresholds;
export const CONTENT_VERSION = SHOULDER.contentVersion;
const POLICY = 'docs/gate-contract.md';
const record = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

/** Does an answered value meet a clause? Strict equality, never type coercion. */
export function valueMatches(clause: Clause, value: unknown): boolean {
  if (clause.equals !== undefined) return value === clause.equals;
  if (clause.in !== undefined) return clause.in.some((v) => v === value);
  if (clause.atLeast !== undefined) return typeof value === 'number' && value >= clause.atLeast
    && (clause.below === undefined || value < clause.below);
  return false;
}

function clauseMatches(clause: Clause, answers: readonly Answer[], forAsking: boolean): boolean {
  const a = answers.find((x) => x.questionId === clause.questionId);
  if (!a) return false;
  if (a.state === 'unknown') return forAsking && clause.orUnknown === true;
  return a.state === 'answered' && valueMatches(clause, a.value);
}

/** Is this question part of the check for these answers? Always-required ones, plus linked ones whose askWhen matches. */
export function isAskedQuestion(q: Question, answers: readonly Answer[]): boolean {
  if (q.tier === 'context') return false;
  return q.required || (q.askWhen ?? []).some((clause) => clauseMatches(clause, answers, true));
}
/** Kept for callers of contract v1: a question is required exactly when it is asked. */
export const isRequiredQuestion = isAskedQuestion;

/** Points an uncertain weighted answer adds: half of the largest single-sign points for that question. */
export function halfPoints(questionId: string, bank: Bank = SHOULDER): number {
  const top = Math.max(0, ...bank.rules.filter((r) => r.points !== undefined && r.all.length === 1
    && r.all[0].questionId === questionId).map((r) => r.points!));
  return top / 2;
}

/** Shoulder bank. Safe to pass as an array callback (it takes one argument). */
export function isValidAnswer(input: unknown): input is SafetyAnswer {
  return isValidAnswerFor(input, SHOULDER);
}

export function isValidAnswerFor(input: unknown, bank: Bank): input is SafetyAnswer {
  if (!record(input)) return false;
  const q = bank.questions.find((item) => item.questionId === input.questionId);
  if (!q || input.type !== q.type) return false;
  if (input.clarificationAttempted !== undefined && typeof input.clarificationAttempted !== 'boolean') return false;
  if (input.state === 'unknown') return input.value === null;
  if (input.state !== 'answered') return false;
  switch (q.type) {
    case 'yesno': return typeof input.value === 'boolean';
    case 'choice': return q.options?.some((option) => option.value === input.value) === true;
    case 'number':
    case 'duration': return typeof input.value === 'number' && Number.isFinite(input.value)
      && input.value >= (q.min ?? 0) && input.value <= (q.max ?? Number.MAX_SAFE_INTEGER);
    default: return false;
  }
}

const RANK: Record<Level, number> = { ROUTINE: 0, SOON: 1, URGENT: 2, EMERGENCY: 3 };

/** Fail closed: no safety bank for this region. Never SAFE. Same output in server/app/gate.py. */
const UNSUPPORTED_REGION: GateOutput = {
  verdict: 'RED_FLAG', level: 'URGENT', score: 0,
  firedRules: [{ ruleId: 'REGION_UNSUPPORTED', matchedAnswers: [], source: POLICY,
    reason: 'No safety questions for this region; clinical review required.' }],
};
export const unsupportedRegionOutput = (): GateOutput => JSON.parse(JSON.stringify(UNSUPPORTED_REGION)) as GateOutput;

/** The registered bank of a region, or null. Never falls back to another region's bank (own keys only: 'constructor' is not a region). */
export function bankFor(region: unknown): Bank | null {
  return typeof region === 'string' && Object.prototype.hasOwnProperty.call(BANKS, region) ? BANKS[region] : null;
}

const isRegisteredBank = (bank: unknown): bank is Bank => Object.values(BANKS).some((registered) => registered === bank);

/** Run the gate for a region by name. A region with no registered bank fails closed (REGION_UNSUPPORTED). */
export function evaluateRegion(input: unknown, region: unknown): GateOutput {
  return evaluate(input, bankFor(region));
}

/**
 * With no bank argument this is the shoulder gate. An argument that is NOT a registered bank (undefined from a failed
 * lookup such as BANKS[region], null, a made-up object) fails closed: it must never be read as "use the shoulder".
 */
export function evaluate(input: unknown, ...rest: [bank?: Bank | null]): GateOutput {
  const bank = rest.length === 0 ? SHOULDER : rest[0];
  if (!isRegisteredBank(bank)) return unsupportedRegionOutput();
  if (!Array.isArray(input) || !input.every((a) => isValidAnswerFor(a, bank))
    || new Set(input.map((a) => a.questionId)).size !== input.length) {
    return { verdict: 'RED_FLAG', level: 'URGENT', score: 0, firedRules: [{ ruleId: 'INPUT_INVALID', matchedAnswers: [],
      source: POLICY, reason: 'Invalid or conflicting answers; clinical review required.' }] };
  }
  const answers = new Map<string, SafetyAnswer>(input.map((a) => [a.questionId, a]));
  const firedRules: FiredRule[] = [];
  let hardStop: Level | null = null;
  let score = 0;
  // 1. Hard stops and weighted signals, in rule order. Any saved answer counts, asked or not.
  for (const rule of bank.rules) {
    if (!rule.all.every((clause) => clauseMatches(clause, input, false))) continue;
    const fired: FiredRule = { ruleId: rule.ruleId, matchedAnswers: rule.all.map((c) => c.questionId),
      source: rule.source, reason: rule.description };
    if (rule.level) {
      fired.level = rule.level;
      if (!hardStop || RANK[rule.level] > RANK[hardStop]) hardStop = rule.level;
    } else {
      fired.points = rule.points ?? 0;
      score += fired.points;
    }
    firedRules.push(fired);
  }
  // 2. An uncertain weighted answer counts half: uncertainty never scores lower than No.
  for (const q of bank.questions) {
    const a = answers.get(q.questionId);
    if (q.tier !== 'weighted' || a?.state !== 'unknown') continue;
    const points = halfPoints(q.questionId, bank);
    if (points <= 0) continue;
    score += points;
    firedRules.push({ ruleId: `W_${q.questionId}`, matchedAnswers: [q.questionId], source: POLICY,
      reason: 'Answer is uncertain; counted at half weight.', points });
  }
  // 3. Completeness of the linked questions that apply to these answers.
  let incomplete = false;
  for (const q of bank.questions.filter((item) => isAskedQuestion(item, input))) {
    const a = answers.get(q.questionId);
    if (!a) {
      incomplete = true;
      firedRules.push({ ruleId: `M_${q.questionId}`, matchedAnswers: [q.questionId], source: POLICY,
        reason: 'Required safety answer is missing.' });
    } else if (a.state === 'unknown' && q.tier === 'hardStop') {
      incomplete = true;
      firedRules.push({ ruleId: `U_${q.questionId}`, matchedAnswers: [q.questionId], source: POLICY,
        reason: a.clarificationAttempted ? 'Uncertainty persists after clarification; clinical review required.'
          : 'Safety answer is uncertain; ask the fixed clarification.' });
    }
  }
  // 4. Danger first, then uncertainty, then the care level from the points.
  if (hardStop || score >= bank.thresholds.URGENT) {
    const level: Level = hardStop && RANK[hardStop] >= RANK.URGENT ? hardStop : 'URGENT';
    return { verdict: 'RED_FLAG', level, score, firedRules };
  }
  if (incomplete) return { verdict: 'CLARIFY', level: null, score, firedRules };
  return { verdict: 'SAFE', level: score >= bank.thresholds.SOON ? 'SOON' : 'ROUTINE', score, firedRules };
}

/**
 * The question's answer, or what it counts as when it was not asked: if every answer that would open it was given and none
 * opened it (a gateway No, or a gradual onset for "changed shape"), it counts as its deniedValue. Null when not known.
 */
export function impliedAnswer(answers: readonly Answer[], questionId: string, bank: Bank = SHOULDER): Answer | null {
  const own = answers.find((a) => a.questionId === questionId);
  if (own) return own;
  const q = bank.questions.find((x) => x.questionId === questionId);
  if (!q || q.deniedValue === undefined || !q.askWhen?.length) return null;
  const closed = q.askWhen.every((clause) => {
    const trigger = impliedAnswer(answers, clause.questionId, bank);
    return trigger?.state === 'answered' && !valueMatches(clause, trigger.value);
  });
  return closed ? { questionId, type: q.type, value: q.deniedValue, state: 'answered' } : null;
}
