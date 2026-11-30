// A server safety result that is stricter than "safe". It can only make the app MORE careful: it never clears anything, never
// changes the phone's gate result and is never written into the saved answers. Kept in memory, per assessment, until a later
// complete upload of the same assessment comes back SAFE.
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { openSafetySession } from '../gate/safetySession';
import type { GateOutput } from '../gate/evaluate';
import { strictest, useCheckInStops } from './checkInStops';

export interface ServerStop { verdict: 'RED_FLAG' | 'CLARIFY'; level: GateOutput['level'] }

export const useServerStops = create<{ stops: Record<string, ServerStop> }>(() => ({ stops: {} }));

/** `complete` is false while the phone still has events to send, or the assessment is not finished: the server has then not judged all of it. */
export function recordServerGate(intakeId: string, gate: { verdict: GateOutput['verdict']; level?: GateOutput['level'] }, complete: boolean): void {
  const stops = { ...useServerStops.getState().stops };
  if (gate.verdict === 'RED_FLAG' || (complete && gate.verdict === 'CLARIFY')) {
    stops[intakeId] = { verdict: gate.verdict, level: gate.level ?? null };
  } else if (complete && gate.verdict === 'SAFE') {
    delete stops[intakeId];
  } else return;
  useServerStops.setState({ stops });
}

export const clearServerStops = () => useServerStops.setState({ stops: {} });

/** The stop of the assessment that is open now (from the server, or from a check-in), or null. */
export function useCurrentServerStop(): ServerStop | null {
  const stops = useServerStops((s) => s.stops);
  const checkIns = useCheckInStops((s) => s.stops);
  const [intakeId, setIntakeId] = useState<string | null>(null);
  const any = Object.keys(stops).length > 0 || Object.keys(checkIns).length > 0;
  useEffect(() => {
    if (!any) return;
    let active = true;
    void openSafetySession().then((s) => { if (active) setIntakeId(s.activeId); }).catch(() => undefined);
    return () => { active = false; };
  }, [any, stops, checkIns]);
  return (intakeId ? strictest(stops[intakeId], checkIns[intakeId]) : undefined) ?? null;
}
