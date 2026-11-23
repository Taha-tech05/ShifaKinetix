import type { ChatQuestion } from '../types';

/**
 * Demo content for the chat UI. PLACEHOLDER wording, not medical content, not read by any rule: draft, awaiting clinician review.
 * No backend and no shared file is used.
 */
const DRAFT = 'draft, awaiting clinician review';
const PLACEHOLDER = 'PLACEHOLDER question, awaiting clinician review';

export const basicsFixture: ChatQuestion = {
  id: 'fx_basics_when',
  type: 'basics',
  text: 'When did the pain start?',
  options: [
    { id: 'today', label: 'Today' },
    { id: 'week', label: 'This week' },
    { id: 'month', label: 'This month' },
    { id: 'longer', label: 'Longer ago' },
  ],
  allow_free_text: true,
  allow_skip: false,
  needs_body: false,
  label: PLACEHOLDER,
  source: 'PLACEHOLDER fixture',
};

export const redFlagFixture: ChatQuestion = {
  id: 'fx_red_chest',
  type: 'red_flag',
  text: 'Do you have chest pain, or trouble breathing, together with the shoulder pain?',
  options: [
    { id: 'yes', label: 'Yes' },
    { id: 'no', label: 'No' },
  ],
  allow_free_text: false,
  allow_skip: false,
  needs_body: false,
  label: DRAFT,
  source: 'PLACEHOLDER fixture',
};

/** A red-flag fixture that WRONGLY says allow_skip and free text: the adapter/chips must still hide Skip. */
export const redFlagBadFlagsFixture: ChatQuestion = { ...redFlagFixture, id: 'fx_red_bad_flags', allow_skip: true, allow_free_text: true };

export const narrowingFixture: ChatQuestion = {
  id: 'fx_narrow_lift',
  type: 'narrowing',
  text: 'Is the pain worse when you lift your arm out to the side?',
  options: [
    { id: 'yes', label: 'Yes' },
    { id: 'no', label: 'No' },
  ],
  allow_free_text: true,
  allow_skip: true,
  needs_body: true,
  label: PLACEHOLDER,
  source: 'PLACEHOLDER fixture',
};

export const movementFixture: ChatQuestion = {
  id: 'fx_move_raise',
  type: 'movement',
  text: 'Did the movement hurt?',
  options: [
    { id: 'yes', label: 'Yes' },
    { id: 'no', label: 'No' },
  ],
  allow_free_text: true,
  allow_skip: true,
  needs_body: true,
  label: PLACEHOLDER,
  source: 'PLACEHOLDER fixture',
};

/** Long text and many options, for wrapping and font-scale checks. */
export const longFixture: ChatQuestion = {
  id: 'fx_long',
  type: 'narrowing',
  text: 'This is a deliberately long placeholder question used to check that the text wraps, grows with the system font size and never collides with other elements on the screen.',
  options: [
    { id: 'a', label: 'Only when I move' },
    { id: 'b', label: 'Mostly at night' },
    { id: 'c', label: 'When I carry something heavy' },
    { id: 'd', label: 'All the time' },
    { id: 'e', label: 'Something else entirely' },
  ],
  allow_free_text: true,
  allow_skip: true,
  needs_body: false,
  label: PLACEHOLDER,
  source: 'PLACEHOLDER fixture',
};

export const chatFixtures: ChatQuestion[] = [basicsFixture, redFlagFixture, narrowingFixture, movementFixture, longFixture];
