// UI-only state of the symptom screen (the 3D scene with the chat sheet). Nothing here is clinical: it carries what a route
// wants shown in the shared sheet and stage, so the 3D body and the sheet can stay mounted while the route changes.
import { createContext } from 'react';
import { create } from 'zustand';
import type { BodyFocus, PickResult } from '../components/body3d/Body3D';
import type { CameraPreset } from '../components/body3d/cameraRig';
import type { BodyLayer, Point3D } from '../regions/types';
import { chatLog } from '../chat/devLog';
import type { ChatQuestion } from '../chat/types';
import type { Movement } from '../movement/movements';
import type { Side } from '../movement/rig';

/** An answer the patient picked from the chips: it shows in the message box and is only saved when they press Send. */
export interface ChatDraft {
  questionId: string;
  /** The chip: an option id, or the Not sure / Skip ids. */
  id: string;
  optionId: string | null;
  source: 'chip' | 'not_sure' | 'skip';
  label: string;
  /** Saves the answer through the route's own handler (the same one the old screen called). */
  commit: () => void;
}

/** What a route hands to the shared sheet. */
export interface SheetContent {
  /** Changes when the question changes: the sheet shows the typing dots, then the new content. */
  contentKey: string;
  /** Question ids this route draws itself, so the history above does not repeat them. */
  ownIds: string[];
  node: React.ReactNode;
  /** The chat's view of the question being asked (the new chat UI only): the composer and the "See the body" pill read it. */
  chat?: { question: ChatQuestion; onFreeText?: (text: string) => void };
}

/** Props the movement route gives the shared movement stage. */
export interface StageProps {
  /** The animated (shoulder) movement. Absent for a static movement, which has no animation: see `still`. */
  movement?: Movement;
  /**
   * A static movement (knee, ankle, lower back): the body is shown still, framed on `focus`, with the structures that may hurt tinted.
   * The body cannot be picked and there are no replay or refocus buttons.
   */
  still?: { id: string; focus: BodyFocus; tintNames: string[]; /** Qualitative narrowing strength per highlighted model mesh. */ tintLevels?: Record<string, 'low' | 'moderate' | 'higher'>; layer?: BodyLayer; /** Frame the camera on the tinted possible muscles. */ focusTint?: boolean;
    /** The possible muscles, named next to the body with their level (Taha's decision, 2026-12-05). */
    labels?: { id: string; name: string; meshNames: string[]; level?: 'low' | 'moderate' | 'higher' }[] };
  side: Side;
  paused: boolean;
  highlightIds: string[];
  autoFocus: boolean;
  /** Result screen: labels with leader lines, the "approximate area" note and the upper-body camera. */
  labelIds?: string[];
  approx?: boolean;
  cameraPreset?: CameraPreset;
  /** How likely each highlighted muscle is (from the narrowing so far): a strong highlight and a label for "higher", a dull one for "low". Undefined until there are enough answers. */
  levels?: Record<string, 'low' | 'moderate' | 'higher'>;
  /** Dev-only "Where did you feel it?": the static body is shown instead of the moving one, framed on `focus`, with the pointed spots marked; every tap goes to onPick. */
  pinpoint?: { focus: BodyFocus; /** Meshes of the pointed zone(s), shaded as one uniform tint. */ tintNames: string[]; /** Small marker at each tapped point (a secondary cue). */ markers: Point3D[]; onPick: (r: PickResult) => void };
}

/**
 * How the sheet should behave for the current step:
 *  - questions: half height
 *  - moving: collapsed to peek while the movement animation plays
 *  - feel: half height, answers shown (after the animation played once)
 *  - redflag: half height, calm red "see a doctor" state
 *  - caution: the same takeover without the red accent (the answers stayed unclear)
 */
export type SceneMode = 'questions' | 'moving' | 'feel' | 'redflag' | 'caution';

interface SceneState {
  sheet: SheetContent | null;
  onBack: (() => void) | null;
  progress: { label: string; value: number } | null;
  mode: SceneMode;
  stepKey: string;
  /** Short movement instruction for the chip over the stage. */
  instruction: string | null;
  stage: StageProps | null;
  /** Increases each time the movement animation has played through once. */
  playedNonce: number;
  demoDismissed: boolean;
  /** Dev composer: what the patient typed (shown as a bubble with a demo line, recorded as Not sure). */
  freeTexts: { id: number; text: string }[];
  /** The picked answer waiting for Send (new chat UI). Cleared when the question changes. */
  draft: ChatDraft | null;
  setDraft: (d: ChatDraft | null) => void;
  /** Saves the picked answer through its own handler. False when there was nothing to send. */
  sendDraft: () => boolean;
  /** The assistant is working on the last answer (typing dots): the orb animates. */
  processing: boolean;
  setProcessing: (p: boolean) => void;
  addFreeText: (text: string) => void;
  setSheet: (s: SheetContent | null) => void;
  setOnBack: (f: (() => void) | null) => void;
  setProgress: (p: SceneState['progress']) => void;
  setStep: (p: { mode: SceneMode; stepKey: string; instruction: string | null }) => void;
  setStage: (s: StageProps | null) => void;
  markPlayed: () => void;
  dismissDemo: () => void;
}

export const useScene = create<SceneState>((set) => ({
  sheet: null,
  onBack: null,
  progress: null,
  mode: 'questions',
  stepKey: '',
  instruction: null,
  stage: null,
  playedNonce: 0,
  demoDismissed: true, // Taha 2026-12-06: the demo notice no longer shows in the chat
  freeTexts: [],
  draft: null,
  setDraft: (draft) => set({ draft }),
  sendDraft: () => {
    const d = useScene.getState().draft;
    if (!d) return false;
    chatLog('send', d.questionId, d.source);
    set({ draft: null });
    d.commit(); // saved at once, before any animation
    return true;
  },
  processing: false,
  setProcessing: (processing) =>
    set((s) => {
      if (s.processing === processing) return s;
      chatLog('assistant working =', processing);
      return { processing };
    }),
  addFreeText: (text) => set((s) => ({ freeTexts: [...s.freeTexts, { id: s.freeTexts.length + 1, text }] })),
  // a new question clears the picked answer of the old one
  setSheet: (sheet) => set((s) => ({ sheet, draft: s.draft && sheet?.chat?.question.id === s.draft.questionId ? s.draft : null })),
  setOnBack: (onBack) => set({ onBack }),
  setProgress: (progress) => set({ progress }),
  setStep: ({ mode, stepKey, instruction }) => set({ mode, stepKey, instruction }),
  setStage: (stage) => set({ stage }),
  markPlayed: () => set((s) => ({ playedNonce: s.playedNonce + 1 })),
  dismissDemo: () => set({ demoDismissed: true }),
}));

/** True inside report/_layout: the shared sheet is there to receive content. Without it (tests, other screens) content renders in place. */
export const SceneHostContext = createContext(false);
