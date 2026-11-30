// What the patient chose under the report ("AI chat", "doctor"), kept so that the thread is the same after leaving the screen and
// coming back. Added to only. It belongs to one assessment: another spot or a new start empties it. In memory only.
import { create } from 'zustand';
import { useSession } from '../store/session';

export type HandoffChoice = 'ai' | 'doctor';

export const useThread = create<{ picked: HandoffChoice[]; pick: (choice: HandoffChoice) => void; clear: () => void }>((set) => ({
  picked: [],
  pick: (choice) => set((s) => (s.picked.includes(choice) ? s : { picked: [...s.picked, choice] })),
  clear: () => set({ picked: [] }),
}));

useSession.subscribe((next, previous) => {
  if (next.selection !== previous.selection || (previous.mode !== null && next.mode === null)) useThread.getState().clear();
});
