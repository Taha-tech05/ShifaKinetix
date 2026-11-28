// The fixed structure-type questions (shared/structure_type_bank_<region>.json): is the pain from a muscle or tendon, a joint or
// capsule, a bone, or a nerve or the neck? One idea per question, one structured answer each (yes / no / unknown).
// Placeholder content, awaiting clinician review. No LLM: the questions and the expected-response table are fixed.
import { getLanguage } from '../i18n';
import type { Language } from '../i18n';
import type { Question } from '../questions/types';
import { LEGACY_FLOW_REGION } from '../regions/registry';
import type { RegionKey } from '../regions/registry';
import { STRUCTURE_BANKS } from './regionData';

export type Category = 'MUSCLE_TENDON' | 'JOINT_CAPSULE' | 'BONE' | 'NERVE_NECK';
export type CategoryOrUnclear = Category | 'UNCLEAR';
export const CATEGORIES: Category[] = ['MUSCLE_TENDON', 'JOINT_CAPSULE', 'BONE', 'NERVE_NECK'];

type Localized = { en: string; ur: string; roman: string };
type Weights = Partial<Record<Category, number>>;
interface BankQuestion {
  questionId: string;
  order: number;
  type: string;
  text: Localized;
  yes: Weights;
  no: Weights;
  /** Muscles (right-side ids) that a yes supports and a no goes against. */
  muscles?: string[];
  source: string;
  label: string;
}

export const STRUCTURE_BANK_LABEL: string = STRUCTURE_BANKS[LEGACY_FLOW_REGION].label;
const cache = new Map<RegionKey, BankQuestion[]>();
function questionsOf(region: RegionKey | null): BankQuestion[] {
  if (!region) return [];
  let q = cache.get(region);
  if (!q) {
    q = (STRUCTURE_BANKS[region].questions as BankQuestion[]).slice().sort((a, b) => a.order - b.order);
    cache.set(region, q);
  }
  return q;
}
const pick = (l: Localized, lang: Language) => l[lang] ?? l.en;
const find = (questionId: string, region: RegionKey | null) => questionsOf(region).find((x) => x.questionId === questionId);

export const BONE_POINT_ID = 'Q_ST_BONE_POINT';
export const TINGLE_ID = 'Q_ST_TINGLE';
export const NUMB_ID = 'Q_ST_NUMB';

export function structureIds(region: RegionKey | null = LEGACY_FLOW_REGION): string[] {
  return questionsOf(region).map((q) => q.questionId);
}

export function isStructureQuestion(questionId: string, region: RegionKey | null = LEGACY_FLOW_REGION): boolean {
  return find(questionId, region) !== undefined;
}

export function structureQuestions(lang: Language = getLanguage(), region: RegionKey | null = LEGACY_FLOW_REGION): Question[] {
  return questionsOf(region).map((q) => ({ questionId: q.questionId, type: 'yesno', text: pick(q.text, lang), source: q.source, label: q.label }));
}

/** The expected-response table: what a yes and a no mean for each category (signed weights). */
export function expectedResponse(questionId: string, region: RegionKey | null = LEGACY_FLOW_REGION): { yes: Weights; no: Weights } | null {
  const q = find(questionId, region);
  return q ? { yes: q.yes, no: q.no } : null;
}

export function structureQuestionText(questionId: string, lang: Language = getLanguage(), region: RegionKey | null = LEGACY_FLOW_REGION): string | null {
  const q = find(questionId, region);
  return q ? pick(q.text, lang) : null;
}

export function categoryName(c: CategoryOrUnclear, lang: Language = getLanguage(), region: RegionKey = LEGACY_FLOW_REGION): string {
  const names = STRUCTURE_BANKS[region].categories as Record<string, Localized>;
  return pick(names[c], lang);
}

/** The muscles a structure-type question speaks about (a yes supports them, a no goes against them), for a side. Only the shoulder bank names any. */
export function structureMuscles(questionId: string, side: 'right' | 'left', region: RegionKey | null = LEGACY_FLOW_REGION): string[] {
  const ids = find(questionId, region)?.muscles ?? [];
  return side === 'right' ? ids : ids.map((id) => id.replace(/_right$/, '_left'));
}
