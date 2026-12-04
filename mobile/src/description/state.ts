// The unsent draft stays in memory only. After explicit consent, a confirmed upload is stored in a separate server table that
// the patient can delete. A danger-phrase hit is logged on the phone as length and hash only; raw words never enter event history.
import { create } from 'zustand';
import { useSession } from '../store/session';
import { useSettings } from '../store/settings';
import { CONSENT_VERSION, FIELD_KEYS, MAX_DESCRIPTION } from './contract';
import type { Field, FieldKey, TypedDescription } from './contract';
import { matchTyped, screenTyped } from './screenTyped';
import { canCheckLang } from './localDetector';
import { regionKeyOf } from '../regions/registry';
import { useHolds } from './holds';
import { descriptionCoverage } from './phraseMap';

interface DescriptionState {
  consent: { version: string; agreedAt: string } | null;
  /** What is in the box. */
  draft: string;
  /** The last text that went through the phrase check: the same words never open the same question a second time. */
  screened: string;
  saved: TypedDescription | null;
  uploaded: boolean;
  agree: () => void;
  type: (draft: string) => void;
  reset: () => void;
}

const EMPTY = { consent: null, draft: '', screened: '', saved: null, uploaded: false };

export const useDescription = create<DescriptionState>((set) => ({
  ...EMPTY,
  agree: () => set({ consent: { version: CONSENT_VERSION, agreedAt: new Date().toISOString() } }),
  // changed words are not the saved words any more
  type: (draft) => set((s) => ({ draft, saved: s.saved && s.saved.rawText === draft ? s.saved : null,
    uploaded: s.saved?.rawText === draft ? s.uploaded : false })),
  reset: () => set(EMPTY),
}));

/**
 * The phrase check on words not yet checked. Called on Save and on every way of leaving the box (skip, Back, app to the
 * background): typed words are checked even when the patient does not keep them. It can only add a hold.
 */
export function screenDraft(intakeId: string, regionId: string): void {
  const { draft, screened } = useDescription.getState();
  if (!draft.trim() || draft === screened) return;
  if (!canCheckLang(regionKeyOf(regionId), useSettings.getState().language ?? 'en')) return;
  if (screenTyped(intakeId, regionId, draft).checked) useDescription.setState({ screened: draft });
}

const unknownFields = (): Record<FieldKey, Field> =>
  Object.fromEntries(FIELD_KEYS.map((k) => [k, { state: 'unknown', values: [] }])) as unknown as Record<FieldKey, Field>;

/**
 * Check, then keep. 'too_long' keeps nothing (the words are still checked, and nothing is cut off). 'not_checked' means the
 * phrase check could not run for this area: nothing is kept. The check always comes first.
 */
export function saveDraft(intakeId: string, regionId: string): 'saved' | 'empty' | 'too_long' | 'not_checked' | 'safety_hold' {
  const { draft, consent } = useDescription.getState();
  if (!consent || !draft.trim()) return 'empty';
  if (!canCheckLang(regionKeyOf(regionId), useSettings.getState().language ?? 'en')) return 'not_checked';
  screenDraft(intakeId, regionId);
  const { checked, tappable, untappable } = matchTyped(regionId, draft);
  if (!checked) return 'not_checked';
  if (draft.length > MAX_DESCRIPTION) return 'too_long';
  if ((useHolds.getState().holds[intakeId] ?? []).length > 0) return 'safety_hold';
  const coverage = descriptionCoverage(regionKeyOf(regionId) ?? '');
  if (!coverage) return 'not_checked';
  useDescription.setState({ saved: {
    source: 'typed-description', rawText: draft, language: 'en', translation: null,
    localCheck: { status: 'run', hitQuestionIds: tappable, unmappedTopicIds: untappable },
    serverOriginalCheck: { status: 'unavailable' }, serverTranslationCheck: { status: 'unavailable' },
    hitQuestionIds: tappable, unmappedTopicIds: untappable,
    // typing is only offered where the area has phrases of its own (localDetector.canCheckTyped)
    coverage, fields: unknownFields(), consent,
  } });
  useDescription.setState({ uploaded: false });
  return 'saved';
}

// a new assessment, another spot or another body model starts without it
useSession.subscribe((next, previous) => {
  if ((previous.mode !== null && next.mode === null) || next.selection !== previous.selection) useDescription.getState().reset();
});
