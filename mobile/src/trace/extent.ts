// "One point" or "multiple muscles": asked only when the patient can point to the spot. It is not an answer: it is never saved,
// uploaded or read by the safety check, and the fork answer is unchanged. It only decides whether the pain trace is offered after
// SAFE. Kept in memory: if it is lost, no trace is offered, which never means "the pain does not travel".
import { create } from 'zustand';
import { useSession } from '../store/session';

export type PainExtent = 'one' | 'several';

export const useExtent = create<{ extent: PainExtent | null; setExtent: (extent: PainExtent | null) => void }>((set) => ({
  extent: null,
  setExtent: (extent) => set({ extent }),
}));

// a new assessment starts without it
useSession.subscribe((next, previous) => {
  if (previous.mode !== null && next.mode === null) useExtent.getState().setExtent(null);
});
