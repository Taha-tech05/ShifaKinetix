import type { ApiClient } from '../../storage/apiClient';
import { confirm, match } from '../../care/matcherApi';
import type { ChatLang } from '../../care/chatApi';
import { composerAllowed } from './helpers';
import { canCheckLang } from '../../description/localDetector';
import { regionKeyOf } from '../../regions/registry';
import { regionName } from '../../gate/region';
import type { ChatQuestion, MatchResult } from '../types';

/** What the host gets back for a write-in: a proposal to show as "Did you mean...?" (never an answer), or nothing. */
export interface WriteInProposal {
  matchId: number; result: MatchResult; escalated: boolean;
  /** Fixed questions the server opened because of a danger phrase. The host asks them as normal questions; they are never answered here. */
  openedQuestionIds: string[];
  /** The server could not read the words for an answer (DEC-7). */
  couldNotRun: boolean;
}

/**
 * A write-in goes to the server matcher only where the composer setting, enabled region and language readiness allow typed text.
 * Otherwise nothing is sent and null is returned: the caller keeps its current
 * behaviour (the text is only a bubble and the question stays Not sure). The result is a proposal: the host shows ConfirmMatchBubble.
 */
export async function proposeWriteIn(api: ApiClient | null, intakeId: string | null, regionId: string | null | undefined,
  question: ChatQuestion, text: string, lang: ChatLang, flags?: { composer: boolean; redFlag: boolean }): Promise<WriteInProposal | null> {
  if (!api || !intakeId || !composerAllowed(question, regionId, flags) || !canCheckLang(regionKeyOf(regionId), lang)) return null;
  // composerAllowed has already refused anything that is not an enabled region, so this is a registry key
  const region = regionName(regionId) || undefined;
  const p = await match(api, { intake_id: intakeId, question_id: question.id, text, lang, ...(region ? { region } : {}), report_unavailable: true });
  return { matchId: p.matchId, escalated: p.escalated, openedQuestionIds: p.openedQuestionIds, couldNotRun: p.couldNotRun,
    result: { optionId: p.result === 'matched' ? p.optionId : null, confidence: p.confidence, needsConfirm: true, redFlagHit: p.redFlagHit } };
}

/** The patient's tap on "Yes" (or on a corrected option). Only this creates an answer, on the server; the host records it after success. */
export function confirmWriteIn(api: ApiClient, matchId: number, optionId: string, corrected: boolean) {
  return confirm(api, matchId, corrected ? { confirmed: true, final_option_id: optionId } : { confirmed: true });
}

/** "None of these": tells the server nothing was confirmed (the question stays Not sure on the phone). */
export function rejectWriteIn(api: ApiClient, matchId: number) {
  return confirm(api, matchId, { confirmed: false });
}
