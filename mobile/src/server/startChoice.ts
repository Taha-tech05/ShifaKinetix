// Has the person chosen how to start in this run of the app (a sign-in, or the offline demo)? In memory only: the server token is
// never stored, so every fresh start asks again and a doctor can sign in first.
import { create } from 'zustand';

export const useStartChoice = create<{ chosen: boolean; choose: () => void }>((set) => ({ chosen: false, choose: () => set({ chosen: true }) }));
