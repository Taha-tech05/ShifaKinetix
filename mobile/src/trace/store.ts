// The trace, in memory only. It is kept outside the app's session store, so the safety fingerprint and the gate's inputs never change.
// It is cleared when the chosen spot changes or the session is reset, and it is lost when the app restarts. Nothing uploads it.
import { create } from 'zustand';
import { useSession } from '../store/session';
import { EMPTY, traceReducer } from './state';
import type { TraceAction, TraceState } from './state';

interface TraceStore {
  trace: TraceState;
  /** True: one finger draws and the body does not turn. False: the body turns as usual. */
  drawing: boolean;
  /** Increases with every turn button, so the same side can be asked for twice. */
  turn: { yaw: number; n: number } | null;
  /** True when the 3D body could not be shown: the list is then used. */
  bodyFailed: boolean;
  setBodyFailed: (failed: boolean) => void;
  dispatch: (a: TraceAction) => void;
  setDrawing: (drawing: boolean) => void;
  turnTo: (yaw: number) => void;
  reset: () => void;
}

export const useTrace = create<TraceStore>((set) => ({
  trace: EMPTY,
  drawing: true,
  turn: null,
  bodyFailed: false,
  setBodyFailed: (bodyFailed) => set({ bodyFailed }),
  dispatch: (a) => set((s) => ({ trace: traceReducer(s.trace, a) })),
  setDrawing: (drawing) => set({ drawing }),
  turnTo: (yaw) => set((s) => ({ turn: { yaw, n: (s.turn?.n ?? 0) + 1 }, drawing: false })),
  reset: () => set({ trace: EMPTY, drawing: true, turn: null, bodyFailed: false }),
}));

useSession.subscribe((next, previous) => {
  if (next.selection !== previous.selection || next.sex !== previous.sex) useTrace.getState().reset();
});
