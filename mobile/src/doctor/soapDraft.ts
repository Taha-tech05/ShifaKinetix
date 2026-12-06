// A starting text for the doctor's reply, laid out as S / O / A / P, put together on the phone from what the case screen has already
// loaded (presentation only). The doctor edits it and taps Send as before; nothing is sent automatically, and the server's text filter
// and approval step still apply.
//
// SAFETY: this text is meant for the PATIENT once the doctor approves it. It is therefore built WITHOUT the ranked differential (no
// condition names), without any score, confidence or percentage, and without the words "injured", "torn" or "diagnosed". Structures are
// named only as "muscles that may be involved" with a qualitative level (High / Medium / Low). The plan line reuses the app's existing
// care-level wording; where none fits, it is a prompt for the doctor, never invented advice. A line whose data is missing is left out.
import { bankFor } from '../gate/evaluate';
import type { Level, Verdict } from '../gate/evaluate';
import type { TKey } from '../i18n';
import { bandOf } from '../narrowing/config';
import { muscleName } from '../narrowing/muscles';
import type { NarrowingOutput } from '../reports/doctorReport';
import { humanize, idLabel } from '../reports/factLabels';
import { keyFacts } from '../reports/reportModel';
import { regionKeyOf } from './assessment';
import { CARE_LABEL, careKey } from './careLevel';

type T = (key: TKey, params?: Record<string, string | number>) => string;

export interface SoapInput {
  region?: string | null;
  facts?: { label: string; value: string }[] | null;
  verdict: Verdict | null;
  level: Level | null;
  /** The server's narrowing. Used only when the gate is SAFE, and only for names and a High / Medium / Low word. */
  narrowing?: NarrowingOutput | null;
}

const MAX_SYMPTOMS = 6;
const MAX_MOVES = 6;
const MAX_STRUCTURES = 3;
/** Words this text must never carry (CLAUDE.md section 3). A line that would carry one is left out. */
const BLOCKED = /\b(injured|torn|tear|diagnos\w*)\b|%/i;
const NOT_THERE = /^(not recorded|not answered|unknown|not sure|)$/i;

const plain = (v: string) => v.replace(/_/g, ' ').trim();
const isYes = (v: string) => /^(yes|true)$/i.test(v.trim());

/** The P line: the app's own next-step wording for the care level, else a prompt for the doctor. */
function planLine(key: ReturnType<typeof careKey>, t: T): string {
  if (key === 'EMERGENCY' || key === 'URGENT') return t('ux.seekUrgent');
  if (key === 'SOON') return t('triage.soonBody');
  return t('doctorFixes.soapPlanTodo');
}

/** The S / O / A / P starting text, one finding per line. Empty when there is nothing to say. */
export function buildSoapDraft(input: SoapInput, t: T): string {
  const { s, o, a, care } = soapSections(input, t);
  const lines = [...s.map((x) => `S: ${x}`), ...o.map((x) => `O: ${x}`), ...a.map((x) => `A: ${x}`), `P: ${planLine(care, t)}`]
    .filter((line) => !BLOCKED.test(line));
  // a plan prompt alone says nothing about the case: no draft then
  return s.length + o.length + a.length === 0 ? '' : lines.join('\n');
}

/** The S / O / A lines (patient-safe: no condition names, scores or the blocked words) and the care level they were built for. */
export function soapSections(input: SoapInput, t: T): { s: string[]; o: string[]; a: string[]; care: ReturnType<typeof careKey> } {
  const region = input.region ?? null;
  const facts = input.facts ?? [];
  const s: string[] = [];
  const o: string[] = [];
  const a: string[] = [];

  // S: where, the key facts the patient reported, then the other things they answered Yes to
  if (region) {
    const key = `care.area.${region}` as TKey;
    const area = t(key);
    s.push(t('doctorFixes.soapArea', { area: area === key ? plain(region) : area }));
  }
  // the patient's answers only: movement results go to O, and raw app answers (ids) are not copied in
  const answers = facts.filter((f) => !/^(App answer |Movement )/.test(f.label));
  for (const f of keyFacts(answers, t)) {
    if (f.recorded && !NOT_THERE.test(f.value.trim())) s.push(`${f.label}: ${plain(f.value)}`);
  }
  // a fact that is one of the key facts above is not repeated
  const isKeyFact = (f: { label: string; value: string }) => keyFacts([f], t).some((k) => k.recorded);
  const symptoms = answers.filter((f) => !isKeyFact(f) && f.label !== 'Tapped region' && isYes(f.value));
  for (const f of symptoms.slice(0, MAX_SYMPTOMS)) s.push(t('doctorFixes.soapYes', { label: f.label.trim() }));

  // O: the movement checks (done or skipped), then the muscles that may be involved (SAFE only, levels in words)
  const moves = facts.filter((f) => /^Movement /.test(f.label)).slice(0, MAX_MOVES);
  for (const f of moves) {
    const name = idLabel(f.label.replace(/^Movement /, '').trim(), region);
    const skipped = /not completed|not sure/i.test(f.value);
    o.push(t('doctorFixes.soapMove', { name, result: skipped ? t('doctorFixes.soapMoveSkipped') : f.value.trim() }));
  }
  if (input.verdict === 'SAFE' && input.narrowing?.candidates.length) {
    const key = regionKeyOf(region ?? undefined);
    const levelWord = (c: number) => {
      const b = bandOf(c);
      return t(b === 'higher' ? 'scene.levelHigh' : b === 'moderate' ? 'scene.levelMedium' : 'scene.levelLow');
    };
    const names = input.narrowing.candidates.slice(0, MAX_STRUCTURES)
      .map((c) => { const n = muscleName(c.muscleId, key); return `${n === c.muscleId ? humanize(c.muscleId) : n} (${levelWord(c.confidence)})`; });
    o.push(t('doctorFixes.soapStructures', { list: names.join(', ') }));
  }

  // A: the care level the gate returned and the rule version of the region's rules
  const care = careKey(input.verdict, input.level);
  if (care !== 'NONE') {
    const version = bankFor(region ?? undefined)?.contentVersion;
    a.push(version ? t('doctorFixes.soapCareRules', { level: t(CARE_LABEL[care]), version }) : t('doctorFixes.soapCare', { level: t(CARE_LABEL[care]) }));
  }

  const clean = (xs: string[]) => xs.filter((line) => !BLOCKED.test(line));
  return { s: clean(s), o: clean(o), a: clean(a), care };
}

/** The P line for the doctor's card: the app's own wording for the care level, never a placeholder. */
export function soapPlan(care: ReturnType<typeof careKey>, t: T): string {
  if (care === 'ROUTINE') return t('doctorFixes.soapPlanRoutine');
  if (care === 'EMERGENCY' || care === 'URGENT' || care === 'SOON') return planLine(care, t);
  return t('doctorFixes.soapPlanReview');
}

export interface SoapCardText { s: string; o: string; /** the one primary working diagnosis (the #1 candidate by default) */ dx: string; a: string; p: string }

/**
 * The doctor-only card text. S and O come from the report, A adds the server's top-ranked condition (doctor only: it is never copied
 * into the text sent to the patient) with the care level and rule version, P is the plan for the care level.
 */
export function buildSoapCard(input: SoapInput & { topCondition?: string | null }, t: T): SoapCardText {
  const { s, o, a, care } = soapSections(input, t);
  // the Assessment proposes ONE working diagnosis, the top-ranked candidate; the rest of the differential stays on its own card
  return { s: s.join('\n'), o: o.join('\n'), dx: input.topCondition?.trim() ?? '', a: a.join('\n'), p: soapPlan(care, t) };
}

/**
 * The plain-language care summary the patient receives once the doctor approves it (Taha, 2026-12-06: a condition name may reach the
 * patient once a doctor has approved it). Made from the doctor's (possibly edited) S, O, A and P: no S/O/A/P tags, no rule version.
 */
export function careSummaryText(card: SoapCardText, t: T): string {
  const assessment = [card.dx.trim() ? t('doctorFixes.summaryCondition', { name: card.dx.trim() }) : '',
    ...card.a.split('\n').filter((line) => !/\(rules /.test(line))].filter(Boolean).join('\n');
  const part = (title: string, body: string) => (body.trim() ? `${title}\n${body.trim()}` : '');
  return [part(t('doctorFixes.summaryHeard'), card.s), part(t('doctorFixes.summaryChecked'), card.o),
    part(t('doctorFixes.summaryAssessment'), assessment), part(t('doctorFixes.summaryNext'), card.p)]
    .filter(Boolean).join('\n\n');
}
