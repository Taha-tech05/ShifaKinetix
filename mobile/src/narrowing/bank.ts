// The fixed banks of discriminator questions (shared/narrowing_bank_<region>.json). One idea per question, one structured
// answer each. Placeholder content, awaiting clinician review. No LLM is involved: the questions are fixed.
import { getLanguage } from '../i18n';
import type { Language } from '../i18n';
import type { Question } from '../questions/types';
import type { Side } from '../regions/types';
import { LEGACY_FLOW_REGION } from '../regions/registry';
import type { RegionKey } from '../regions/registry';
import { DISCRIMINATOR_BANKS } from './regionData';

type Localized = { en: string; ur: string; roman: string };
interface BankQuestion {
  questionId: string;
  order: number;
  type: string;
  text: Localized;
  supports: string[];
  why: Localized;
  source: string;
  label: string;
}

export const BANK_LABEL: string = DISCRIMINATOR_BANKS[LEGACY_FLOW_REGION].label;
const cache = new Map<RegionKey, BankQuestion[]>();
/** The questions of a region in order. No region (an unknown id): none. */
function questionsOf(region: RegionKey | null): BankQuestion[] {
  if (!region) return [];
  let q = cache.get(region);
  if (!q) {
    q = (DISCRIMINATOR_BANKS[region].questions as BankQuestion[]).slice().sort((a, b) => a.order - b.order);
    cache.set(region, q);
  }
  return q;
}
const pick = (l: Localized, lang: Language) => l[lang] ?? l.en;
const find = (questionId: string, region: RegionKey | null) => questionsOf(region).find((x) => x.questionId === questionId);

/** The structure ids of a question for a side: the shoulder data names the right-side muscles, the left side uses the matching ones. Other regions' muscle ids have no side. */
export const forSide = (ids: string[], side: Side): string[] => (side === 'right' ? ids : ids.map((id) => id.replace(/_right$/, '_left')));

export function discriminatorIds(region: RegionKey | null = LEGACY_FLOW_REGION): string[] {
  return questionsOf(region).map((q) => q.questionId);
}

export function isDiscriminator(questionId: string, region: RegionKey | null = LEGACY_FLOW_REGION): boolean {
  return find(questionId, region) !== undefined;
}

/** The questions as the app's Question objects, in order, in the current language. */
export function discriminatorQuestions(lang: Language = getLanguage(), region: RegionKey | null = LEGACY_FLOW_REGION): Question[] {
  return questionsOf(region).map((q) => ({ questionId: q.questionId, type: 'yesno', text: pick(q.text, lang), source: q.source, label: q.label }));
}

export function supportsOf(questionId: string, side: Side, region: RegionKey | null = LEGACY_FLOW_REGION): string[] {
  const q = find(questionId, region);
  return q ? forSide(q.supports, side) : [];
}

export function questionText(questionId: string, lang: Language = getLanguage(), region: RegionKey | null = LEGACY_FLOW_REGION): string | null {
  const q = find(questionId, region);
  return q ? pick(q.text, lang) : null;
}

export function questionWhy(questionId: string, lang: Language = getLanguage(), region: RegionKey | null = LEGACY_FLOW_REGION): string | null {
  const q = find(questionId, region);
  return q ? pick(q.why, lang) : null;
}

/** A question with one idea has no "or" / "and" joining two things to answer yes or no to. */
export function looksDoubleBarrelled(text: string): boolean {
  return /\b(or|and)\b/i.test(text);
}
