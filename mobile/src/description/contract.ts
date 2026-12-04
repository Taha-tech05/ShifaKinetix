// Patient-authored description. It is separately stored after explicit consent and a complete SAFE assessment; it never
// answers a safety question, lowers care, or enters the session's structured answers.
import type { ApiClient } from '../storage/apiClient';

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

/** 'acknowledged' only after server confirmation. Failures are rendered without echoing server details or raw text. */
export interface DescriptionSender {
  send(api: ApiClient, intakeId: string, description: TypedDescription): Promise<{ status: 'acknowledged' } | { status: 'not_sent' }>;
  delete(api: ApiClient, intakeId: string): Promise<void>;
}

/** Software policy, not a medical threshold. */
export const MAX_DESCRIPTION = 500;
/** Must match the consent string/version enforced by server/app/description_api.py. */
export const CONSENT_VERSION = 'description-server-1';
