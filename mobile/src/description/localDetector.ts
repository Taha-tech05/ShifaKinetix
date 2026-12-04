// The red-flag phrase detector on the phone: the same rules and the same shared list as server/app/phrase_detector.py, so typed
// words are checked also without the server. Draft, awaiting clinician review. Both sides are tested against the same cases
// (__tests__/fixtures/detectorParity.json; server/tests/test_phone_detector_parity.py).
//
//  * A hit never answers anything: it only says which FIXED question must be asked.
//  * It only matches words; nothing is interpreted, and a negated phrase still hits (a missed danger is the worst error).
//  * SA-11 option A adds a loose English-only rule-based match; it may add false alarms and has not had independent quality evaluation.
//  * It remains incomplete. "No hit" never means "no danger", and no screen says it does.
//  * A region is checked only when the shared list holds phrases of its own. Elsewhere typed words cannot be checked.
import phrasesFile from '../../../shared/red_flag_phrases.json';
import { bankFor } from '../gate/evaluate';
import { LEGACY_FLOW_REGION } from '../regions/registry';

export interface PhraseHit { questionId: string; value: unknown; entryId: string; lang: string }

interface Entry { id: string; questionId: string; value: unknown; lang: string; region?: string; phrases: string[] }

const ENTRIES = (phrasesFile as unknown as { entries: Entry[] }).entries;
/** Keep in step with server/app/phrase_detector.py:READY_LANGUAGES. The mobile phrase file may contain drafts for other languages,
 * but typed safety and doctor messaging stay off until the server enables and reviews that language. */
export const READY_TYPED_LANGUAGES = ['en'] as const;
/** In the shared file an entry that names no region belongs to the first one. */
const homeOf = (e: Entry) => e.region ?? LEGACY_FLOW_REGION;
/** Questions that mean the same in every bank, so their phrases also serve other regions that ask them as a hard stop. */
const UNIVERSAL = new Set(['chest', 'breathing']);
// SA-11 option A: additive, English-only matching backstop. It only opens a
// fixed question and never answers or clears it. Keep aligned with Python.
const LOOSE_STOP = new Set('i my me the a an is are was were am be been has have had to of in on at it its this that these those and or for with very really just even all so do does did your you after since when while because but if then than as by from into up out'.split(' '));
const LOOSE_WINDOW = 6;

const ARABIC_TO_URDU: Record<number, number> = { 0x064a: 0x06cc, 0x0649: 0x06cc, 0x0643: 0x06a9, 0x06c0: 0x06c1, 0x0629: 0x06c1 };
/** Diacritics, tatweel, zero-width characters and direction marks, as code point ranges. */
const HIDDEN: [number, number][] = [[0x064b, 0x065f], [0x0670, 0x0670], [0x0640, 0x0640], [0x200b, 0x200f], [0x202a, 0x202e],
  [0x2066, 0x2069], [0xfeff, 0xfeff]];
const APOSTROPHES = new Set([0x27, 0x2019, 0x2018, 0x60, 0xb4]);
/**
 * Built when first used, never as a literal: an engine without Unicode properties would reject a literal when the app is loaded
 * and stop it from starting. Built here, the failure only turns this checker off (patterns() catches it), and typing with it.
 */
let notWord: RegExp | null = null;
const notWordPattern = () => (notWord ??= new RegExp('[^\\p{L}\\p{N}_]+', 'gu'));

export function normalize(text: string): string {
  let out = '';
  for (const ch of text.normalize('NFKC').toLowerCase()) {
    const code = ch.codePointAt(0)!;
    const mapped = ARABIC_TO_URDU[code] ?? code;
    if (HIDDEN.some(([a, b]) => mapped >= a && mapped <= b) || APOSTROPHES.has(mapped)) continue;
    out += String.fromCodePoint(mapped);
  }
  return out.replace(notWordPattern(), ' ').trim();
}

function looseStem(word: string): string {
  for (const suffix of ['ing', 'ed', 'es', 's']) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 3) return word.slice(0, -suffix.length);
  }
  return word;
}

function looseTokens(text: string): string[] {
  return normalize(text).split(' ').filter((word) => !!word && !LOOSE_STOP.has(word)).map(looseStem);
}

const loosePhraseCache = new Map<string, Set<string>>();
function looseMatch(textWords: string[], phrase: string): boolean {
  let needed = loosePhraseCache.get(phrase);
  if (!needed) { needed = new Set(looseTokens(phrase)); loosePhraseCache.set(phrase, needed); }
  if (needed.size < 2) return false; // single-word phrases stay exact-only
  const positions = textWords.flatMap((word, index) => needed.has(word) ? [index] : []);
  if (new Set(positions.map((index) => textWords[index])).size < needed.size) return false;
  return positions.some((start) => needed.size === new Set(textWords.slice(start, start + LOOSE_WINDOW).filter((word) => needed.has(word))).size);
}

function serves(entry: Entry, region: string): boolean {
  if (homeOf(entry) === region) return true;
  if (!UNIVERSAL.has(entry.questionId)) return false;
  const mine = bankFor(homeOf(entry))?.questions.find((q) => q.questionId === entry.questionId);
  const theirs = bankFor(region)?.questions.find((q) => q.questionId === entry.questionId) as
    (undefined | { type: string; tier?: string; dangerAnswers?: unknown[] });
  return !!mine && !!theirs && mine.type === theirs.type && theirs.tier === 'hardStop' && !!theirs.dangerAnswers?.includes(entry.value);
}

/** The compiled phrases, or null when the list is not usable: then nothing counts as checked and typing is off. */
let compiled: { entry: Entry; words: string }[] | null | undefined;
const regionalEntries = new Map<string, Entry[]>();
function entriesFor(region: string): Entry[] {
  const cached = regionalEntries.get(region);
  if (cached) return cached;
  const out = ENTRIES.filter((entry) => serves(entry, region));
  regionalEntries.set(region, out);
  return out;
}
function patterns(): { entry: Entry; words: string }[] | null {
  if (compiled !== undefined) return compiled;
  try {
    const out: { entry: Entry; words: string }[] = [];
    for (const entry of ENTRIES) {
      const question = bankFor(homeOf(entry))?.questions.find((q) => q.questionId === entry.questionId) as
        (undefined | { dangerAnswers?: unknown[] });
      if (!question?.dangerAnswers?.includes(entry.value)) throw new Error('bad entry'); // a phrase may only raise a danger answer
      for (const phrase of entry.phrases) {
        const words = normalize(phrase);
        if (!words) throw new Error('empty phrase');
        out.push({ entry, words: ` ${words} ` });
      }
    }
    // a self-test: a listed phrase must be found in a sentence of its own language
    for (const lang of new Set(ENTRIES.map((e) => e.lang))) {
      const sample = out.find((p) => p.entry.lang === lang)!;
      if (!` ${normalize(`x ${sample.words} y`)} `.includes(sample.words)) throw new Error('self-test failed');
    }
    compiled = out;
  } catch { compiled = null; }
  return compiled;
}

/** Can typed words be checked for this region (a registry key)? */
export function canCheckTyped(region: string | null | undefined): boolean {
  return !!region && !!patterns() && ENTRIES.some((e) => homeOf(e) === region);
}

/** Can typed words in this language be checked for this region? The box is off unless both a region and its language are listed. */
export function canCheckLang(region: string | null | undefined, lang: string | null | undefined): boolean {
  return !!region && !!lang && (READY_TYPED_LANGUAGES as readonly string[]).includes(lang)
    && !!patterns() && ENTRIES.some((e) => e.lang === lang && serves(e, region));
}

/** The danger answers the text states, one for each question (the first phrase that matched). Null: it could NOT be checked. */
export function detect(text: string, region: string | null | undefined): PhraseHit[] | null {
  if (!canCheckTyped(region)) return null;
  // the WHOLE text: words cut off here would be reported as checked and a danger phrase in them would be missed. (The server
  // reads at most 2000 characters, and its routes refuse longer words; the description box on the phone has no limit.)
  const spaced = ` ${normalize(text)} `;
  const hits = new Map<string, PhraseHit>();
  const looseWords = looseTokens(text);
  for (const { entry, words } of patterns()!) {
    if (!hits.has(entry.questionId) && serves(entry, region!) && spaced.includes(words)) {
      hits.set(entry.questionId, { questionId: entry.questionId, value: entry.value, entryId: entry.id, lang: entry.lang });
    }
  }
  // Additive English-only loose backstop: same entry + region constraints as
  // exact matching. This can open questions only; it cannot supply answers.
  for (const entry of entriesFor(region!)) {
    if (entry.lang !== 'en' || hits.has(entry.questionId)) continue;
    if (entry.phrases.some((phrase) => looseMatch(looseWords, phrase))) {
      hits.set(entry.questionId, { questionId: entry.questionId, value: entry.value, entryId: entry.id, lang: entry.lang });
    }
  }
  return [...hits.values()];
}
