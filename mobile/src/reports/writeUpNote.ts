// The doctor report's muscle write-up (`muscleNote`) read into parts for display (presentation only, doctor-only screen).
// The server builds the note by code (server/app/writeup.py template_muscle_note, with the narrowing reasons of
// server/app/narrowing.py and server/app/question_muscles.py). This only splits that text: the candidates keep the server's order and
// values, nothing is ranked, added or removed. Any text that is not in that form (an AI-written note, a changed template) is not parsed:
// the caller shows the original text instead.

export type NoteBasis = 'questions' | 'movements';
export interface NoteCandidate {
  muscleId: string;
  /** The server's matching score, as it wrote it; null when the note gave none (a single candidate). Doctor-only. */
  confidence: number | null;
  /** `primary`: the note points to this one muscle. `tied`: one of a group the answers could not separate. */
  status: 'primary' | 'tied';
  /** How many muscles were this close, and how many are shown, when the server said so. */
  close: { total: number; shown: number } | null;
  matched: string[];
  unmatched: string[];
  unknown: string[];
  /** Pain location the server said fits this muscle, as it wrote it; null when there is none. */
  locationFits: string | null;
}
export interface ParsedNote { basis: NoteBasis; candidates: NoteCandidate[] }

const BASIS: Record<string, NoteBasis> = { 'The fixed muscle questions': 'questions', 'Movement testing': 'movements' };
const HEAD = '(The fixed muscle questions|Movement testing)';
const ID = '[A-Za-z0-9_]+';

const list = (s: string): string[] => {
  const v = s.trim();
  return v === '' || v.toLowerCase() === 'none' ? [] : v.split(',').map((x) => x.trim()).filter(Boolean);
};

/** One candidate's reason: an optional note, then "matched: ...; unmatched: ...; unknown: ...", then an optional location sentence. */
function parseReason(reason: string): Omit<NoteCandidate, 'muscleId' | 'confidence' | 'status'> | null {
  const m = /matched: ([^;]*); unmatched: ([^;]*); unknown: ([^.;]*)\.?(?:\s*Pain location fits: ([^.]*)\.?)?\s*$/.exec(reason.trim());
  if (!m) return null;
  const close = /(\d+) muscles are this close; (\d+) are shown/.exec(reason);
  return {
    matched: list(m[1]!), unmatched: list(m[2]!), unknown: list(m[3]!),
    locationFits: m[4]?.trim() || null,
    close: close ? { total: Number(close[1]), shown: Number(close[2]) } : null,
  };
}

/** The note as parts, or null when it is not in the server's code-built form (then the original text is shown). */
export function parseMuscleNote(note: string | null | undefined): ParsedNote | null {
  const text = (note ?? '').trim();
  if (!text) return null;
  const none = new RegExp(`^${HEAD} did not point to a specific muscle\\.?$`).exec(text);
  if (none) return { basis: BASIS[none[1]!]!, candidates: [] };
  const one = new RegExp(`^${HEAD} points? to (${ID}) \\(([\\s\\S]*)\\)\\.?$`).exec(text);
  if (one) {
    const r = parseReason(one[3]!);
    return r ? { basis: BASIS[one[1]!]!, candidates: [{ muscleId: one[2]!, confidence: null, status: 'primary', ...r }] } : null;
  }
  const many = new RegExp(`^${HEAD} could not settle on one muscle: ([\\s\\S]*)$`).exec(text);
  if (!many) return null;
  const branches = many[2]!.split(new RegExp(`;\\s*(?=if ${ID}: confidence )`));
  const candidates: NoteCandidate[] = [];
  for (const b of branches) {
    const m = new RegExp(`^if (${ID}): confidence (-?\\d+(?:\\.\\d+)?), ([\\s\\S]*)$`).exec(b.trim());
    if (!m) return null;
    const r = parseReason(m[3]!);
    if (!r) return null;
    candidates.push({ muscleId: m[1]!, confidence: Number(m[2]), status: 'tied', ...r });
  }
  return candidates.length ? { basis: BASIS[many[1]!]!, candidates } : null;
}
