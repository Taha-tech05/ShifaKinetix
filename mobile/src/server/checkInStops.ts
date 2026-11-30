// Stops raised by a follow-up check-in. A stop only ever adds caution: it never changes the phone's gate result or the saved
// safety answers, and no server result clears it. It is logged on the phone (storage/intakeStore.ts, append-only) and loaded again
// when the store opens (storage/nativeStore.ts), so it survives a restart. A new assessment starts without it.
// Keep this module free of app imports: the storage layer loads it.
import { create } from 'zustand';
import type { GateOutput } from '../gate/evaluate';

export interface CheckInStop { verdict: 'RED_FLAG' | 'CLARIFY'; level: GateOutput['level'] }

export const useCheckInStops = create<{ stops: Record<string, CheckInStop> }>(() => ({ stops: {} }));

/** The more careful of two stops: a red flag beats an unclear result, and an emergency level is never lost. */
export function strictest(a: CheckInStop | undefined, b: CheckInStop | undefined): CheckInStop | undefined {
  if (!a || !b) return a ?? b;
  if (a.verdict !== b.verdict) return a.verdict === 'RED_FLAG' ? a : b;
  return b.level === 'EMERGENCY' ? b : a;
}

export function recordCheckInStop(intakeId: string, stop: CheckInStop): void {
  const stops = useCheckInStops.getState().stops;
  useCheckInStops.setState({ stops: { ...stops, [intakeId]: strictest(stops[intakeId], stop)! } });
}

export const clearCheckInStops = () => useCheckInStops.setState({ stops: {} });
