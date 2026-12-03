import type { FiredRule } from '../gate/evaluate';
import type { TKey } from '../i18n';
import type { DoctorReport } from './doctorReport';

type T = (key: TKey, params?: Record<string, string | number>) => string;

/** The server writes an unsure answer as "Not sure" (or, from older data, "unknown"); it is always shown as "Not sure", never as no and never blank. */
export function factValue(value: string, t: T): string {
  const v = value.trim().toLowerCase();
  if (v === '' || v === 'unknown' || v === 'not sure' || v === 'unsure') return t('doctorReport.notSure');
  if (v === 'true' || v === 'yes') return t('doctorAudit.yes');
  if (v === 'false' || v === 'no') return t('doctorAudit.no');
  return value;
}

/** The key facts the doctor reads first, in this order. Each is found by the words of the server's own fact labels. */
const KEY_FACTS: { id: TKey; match: RegExp }[] = [
  { id: 'doctorUi.fact.onset', match: /onset|start|sudden|began|when did/i },
  { id: 'doctorUi.fact.pain', match: /pain.*(score|scale|out of|0|10)|how (bad|severe)|severity/i },
  { id: 'doctorUi.fact.side', match: /side|left|right|tapped region/i },
  { id: 'doctorUi.fact.duration', match: /how long|duration|weeks|days|since/i },
  { id: 'doctorUi.fact.sensation', match: /numb|tingl|pins|sensation|weak/i },
  { id: 'doctorUi.fact.inflammation', match: /swell|red|warm|hot|inflam/i },
  { id: 'doctorUi.fact.illness', match: /fever|ill|unwell|infection|cancer|history/i },
];
export interface KeyFact { id: TKey; label: string; value: string; recorded: boolean }
/**
 * The seven key facts. A fact is taken from the first server fact whose label matches; a label that matched is not used twice.
 * A fact the server did not send is "Not recorded", and an unsure answer is "Not sure". Never blank, never guessed.
 */
export function keyFacts(facts: DoctorReport['facts'], t: T): KeyFact[] {
  const used = new Set<number>();
  return KEY_FACTS.map(({ id, match }) => {
    const at = facts.findIndex((f, i) => !used.has(i) && match.test(f.label));
    if (at < 0) return { id, label: t(id), value: t('doctorUi.notRecorded'), recorded: false };
    used.add(at);
    return { id, label: t(id), value: factValue(facts[at].value, t), recorded: true };
  });
}

/**
 * A fired rule as a doctor reads it: the plain reason first, then the source; the id is small and muted. The gate's one catch-all rule
 * (INPUT_INVALID) says only "Invalid or conflicting answers", so that rule is explained in words; every other rule shows its own reason.
 */
export function ruleLine(rule: FiredRule, t: T): { reason: string; source: string; id: string } {
  return { reason: rule.ruleId === 'INPUT_INVALID' ? t('doctorUi.ruleInvalid') : rule.reason, source: rule.source, id: rule.ruleId };
}
