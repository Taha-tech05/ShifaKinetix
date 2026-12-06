// Readable labels for the ids the server puts in a doctor report (presentation only, doctor-only screens). The server's facts, question
// ids and movement ids are shown as words: an existing question or movement wording when the app has one, else the id in plain words.
// Nothing is ranked, scored, added or removed here; an id the app cannot name is still shown (never hidden).
import { bankFor } from '../gate/evaluate';
import { getLanguage } from '../i18n';
import type { TKey } from '../i18n';
import { findGuidedMovement } from '../movement/regionMovements';
import { questionText } from '../narrowing/bank';
import { structureQuestionText } from '../narrowing/structureBank';
import { regionKeyOf } from '../doctor/assessment';
import type { RegionKey } from '../regions/registry';

type T = (key: TKey, params?: Record<string, string | number>) => string;

/** "seated_knee_lift" -> "Seated knee lift". */
export const humanize = (id: string): string => {
  const words = id.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  return words ? words[0]!.toUpperCase() + words.slice(1) : id;
};
const lowerFirst = (s: string) => (s ? s[0]!.toLowerCase() + s.slice(1) : s);

/**
 * The words of a question or movement id, in the app's language: the narrowing banks, the structure-type banks, the region's fixed
 * questions, then the guided movements. Null when the app has no wording for it.
 */
export function idWording(id: string, region?: string | null): string | null {
  const key: RegionKey | null = regionKeyOf(region ?? undefined);
  const lang = getLanguage();
  if (key) {
    const q = questionText(id, lang, key) ?? structureQuestionText(id, lang, key)
      ?? bankFor(key)?.questions.find((x) => x.questionId === id)?.wording ?? null;
    if (q) return q;
  }
  const m = findGuidedMovement(id);
  if (m) return m.name[lang] ?? m.name.en;
  return null;
}

/** A question or movement id as words; an id the app cannot name is shown in plain words (Q_ ids stay as they are). */
export function idLabel(id: string, region?: string | null): string {
  return idWording(id, region) ?? (/^Q_/.test(id) ? id : humanize(id));
}

export type FactState = 'matched' | 'contradicted' | 'unknown';
export interface FactChip { raw: string; label: string; state: FactState }

/**
 * One fact of the ranked differential ("region_front=true", "onset=gradual", "sideways_raise=positive", "seated_knee_lift") as words.
 * The part before "=" is the feature; "=true" is dropped, "=false" reads "No ...", a movement result reads "(positive)/(negative)",
 * any other value is "Feature: value". The value is the patient's own answer, so it is never dropped when it changes the meaning.
 */
export function factLabel(raw: string, t: T, region?: string | null): string {
  const at = raw.indexOf('=');
  const name = (at < 0 ? raw : raw.slice(0, at)).trim();
  const value = at < 0 ? null : raw.slice(at + 1).trim();
  const where = /^region_(.+)$/.exec(name);
  const base = where ? t('doctorFixes.factRegion', { where: lowerFirst(humanize(where[1]!)) }) : idLabel(name, region);
  const v = value?.toLowerCase() ?? null;
  if (v === null || v === '' || v === 'true' || v === 'yes') return base;
  if (v === 'false' || v === 'no') return t('doctorFixes.factNo', { label: lowerFirst(base) });
  if (v === 'positive') return t('doctorFixes.factPositive', { label: base });
  if (v === 'negative') return t('doctorFixes.factNegative', { label: base });
  return t('doctorFixes.factValue', { label: base, value: lowerFirst(humanize(value!)) });
}

/** The three fact lists of one differential item as chips, in the server's order: confirmed, then against, then not known. */
export function factChips(item: { matchedFacts?: string[]; contradictedFacts?: string[]; unknownFacts?: string[] }, t: T, region?: string | null): FactChip[] {
  const of = (list: string[] | undefined, state: FactState) => (list ?? []).map((raw) => ({ raw, state, label: factLabel(raw, t, region) }));
  return [...of(item.matchedFacts, 'matched'), ...of(item.contradictedFacts, 'contradicted'), ...of(item.unknownFacts, 'unknown')];
}
