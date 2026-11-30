// The typed description (docs/trace-and-description-plan.md section 10). A PROPOSAL for shared/formats.md version 4 (request:
// docs/review/trace-and-description-change-request.md section 3): nothing here is an agreed format yet. Draft, awaiting
// clinician review. It never answers a safety question, never lowers care and is never written into the session's answers.

/** A check that did not run is 'unavailable' and carries NO hit lists: it can never read as "nothing found". */
export type Check =
  | { status: 'run'; hitQuestionIds: string[]; unmappedTopicIds: string[] }
  | { status: 'unavailable' }
  | { status: 'not_needed' };

export const FIELD_KEYS = ['onset', 'character', 'aggravating'] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];
/** 'unknown' has no values. Unknown is never "no". */
export type Field = { state: 'confirmed' | 'unknown'; values: string[] };

export interface TypedDescription {
  source: 'typed-description';
  rawText: string;
  language: 'en' | 'ur' | 'roman' | 'unknown';
  /** Null: no translation is available. */
  translation: string | null;
  localCheck: Check;
  serverOriginalCheck: Check;
  serverTranslationCheck: Check;
  hitQuestionIds: string[];
  unmappedTopicIds: string[];
  coverage: 'universal_only' | 'universal_and_region';
  fields: Record<FieldKey, Field>;
  consent: { version: string; agreedAt: string };
}

/** A hit the server found after upload (plan section 9). Only the server writes it; doctor only. */
export interface LateHit {
  topicId: string;
  /** Null: no fixed question matches it. */
  questionId: string | null;
  phraseEntryId: string;
  language: 'en' | 'ur' | 'roman';
  foundBy: 'server_original' | 'server_translation';
  detectedAt: string;
  reportedByPhone: boolean;
  questionStatus: 'awaiting_tap' | 'tapped_after_detection' | 'unmapped';
}

/** 'acknowledged' ONLY when the server has confirmed it stored the description. Anything else is 'not_sent'. */
export interface DescriptionSender {
  send(intakeId: string, description: TypedDescription): Promise<{ status: 'acknowledged' } | { status: 'not_sent' }>;
}

/** Software policy, not a medical threshold. */
export const MAX_DESCRIPTION = 500;
/**
 * The wording the patient agrees to. It says nothing is sent. When a real sender exists the wording changes, and this version
 * must change with it: agreeing to this one is never consent to send.
 */
export const CONSENT_VERSION = 'description-on-phone-1';
