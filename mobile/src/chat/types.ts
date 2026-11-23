/**
 * Types of the chat UI (presentation only). A ChatQuestion is a view of a question that already exists elsewhere
 * (gate bank, basics, narrowing, movements); the shared files are never changed, see adapters.ts.
 */

export type ChatQuestionType = 'basics' | 'red_flag' | 'narrowing' | 'movement';

export interface ChatOption {
  id: string;
  label: string;
}

export interface ChatQuestion {
  id: string;
  type: ChatQuestionType;
  text: string;
  options: ChatOption[];
  /** May the patient write in their own words? Red-flag questions: only when FREE_TEXT_ON_RED_FLAG is on. */
  allow_free_text: boolean;
  /** Skip means "unknown". Never true for red_flag (the adapter forces it off). */
  allow_skip: boolean;
  /** How the question is answered: tappable options (default), a number typed into a field, or several options at once with a Done button. */
  input?: 'options' | 'numeric' | 'multi';
  /** Offer "Not sure" (= unknown). Default true; false only where the old screen had no such answer (the "I tried it" step of a movement). */
  allow_not_sure?: boolean;
  /** Show the "See the body" pill (the question refers to something on the 3D body). */
  needs_body: boolean;
  /** Review status shown with the question, e.g. "draft, awaiting clinician review". */
  label?: string;
  /** Where the question comes from. */
  source?: string;
}

/** How an answer was given. Only chip and write_in_confirmed can produce an answered value. */
export type AnswerSource = 'chip' | 'write_in_confirmed' | 'write_in_unmatched' | 'skip' | 'not_sure';

export interface AnswerEvent {
  questionId: string;
  /** The chosen option; null for not_sure, skip and write_in_unmatched. */
  optionId: string | null;
  source: AnswerSource;
  /** What the patient typed, kept exactly; null when nothing was typed. */
  rawText: string | null;
}

/**
 * Result of matching free text to an option. The matcher itself is NOT part of this UI work: the chat only displays a result.
 * redFlagHit: the text suggests danger. The chat then shows the escalation prompt (SOS + Talk to a doctor) and skips the normal flow.
 */
export interface MatchResult {
  optionId: string | null;
  confidence: number;
  needsConfirm: boolean;
  redFlagHit: boolean;
}

export type ChatMessage =
  | { id: string; role: 'assistant'; text: string; label?: string }
  | { id: string; role: 'user'; text: string };
