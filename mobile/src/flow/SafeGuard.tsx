import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppText } from '../components/AppText';
import { openSafetySession, safetyFingerprint } from '../gate/safetySession';
import { isSelectionBlocked } from '../regions/guard';
import { REGION_UNAVAILABLE_ROUTE } from '../regions/registry';
import { useSession } from '../store/session';
import { useServerStops } from '../server/serverStop';
import { strictest, useCheckInStops } from '../server/checkInStops';
import { UNMAPPED, useHolds } from '../description/holds';
import { isSafe, routeAfterGate } from './intake';

/**
 * Wraps every screen that is only for a SAFE verdict (movements, follow-up questions, result, advice).
 * Without the verdict SAFE it sends the patient back to where the verdict leads, and renders nothing else.
 * A region that is not enabled (regions/registry.ts) never passes, whatever the stored verdict is: it goes to the neutral
 * "not available yet" screen first.
 * A stricter result from the server for the open assessment also blocks these screens (server/serverStop.ts). It only ever adds
 * a stop: without the phone's own SAFE nothing here is shown, whatever the server says.
 */
export function SafeGuard({ children, routineOnly = false }: { children: React.ReactNode; routineOnly?: boolean }) {
  const verdict = useSession((s) => s.gateVerdict);
  const level = useSession((s) => s.gateOutput?.level);
  const reaskDone = useSession((s) => s.reaskDone);
  const fingerprint = useSession(safetyFingerprint);
  const answers = useSession((s) => s.answers);
  const movements = useSession((s) => s.movementResults);
  const selection = useSession((s) => s.selection);
  const [confirmed, setConfirmed] = useState<{ intakeId: string | null; fingerprint: string; answers: typeof answers; movements: typeof movements; selection: typeof selection } | null>(null);
  const serverStops = useServerStops((s) => s.stops);
  const checkInStops = useCheckInStops((s) => s.stops);
  const holds = useHolds((s) => s.holds);
  const [error, setError] = useState('');
  const blocked = isSelectionBlocked(selection);
  // A live edit deliberately invalidates SAFE before its async checkpoint finishes.
  // Only a previously verified assessment may wait here; an unverified direct link
  // or a changed selection must still return to the safety questionnaire.
  const rechecking = verdict === null && confirmed !== null && selection !== null
    && confirmed.selection === selection;
  useEffect(() => {
    let active = true;
    if (blocked) return () => { active = false; };
    if (verdict === 'SAFE' || rechecking) void openSafetySession().then(async (s) => ({ out: await s.checkpoint(), intakeId: s.activeId })).then(({ out, intakeId }) => {
      if (active && out.verdict === 'SAFE') { setConfirmed({ intakeId, fingerprint, answers, movements, selection }); setError(''); }
    }).catch(() => { if (active) setError('Saved safety answers could not be verified. Return to the safety check.'); });
    return () => { active = false; };
  }, [fingerprint, verdict, answers, movements, selection, rechecking, blocked]);
  if (blocked) return <Redirect href={REGION_UNAVAILABLE_ROUTE} />;
  if (error) return <Redirect href="/report/danger" />;
  const serverStop = confirmed?.intakeId ? strictest(serverStops[confirmed.intakeId], checkInStops[confirmed.intakeId]) : undefined;
  if (serverStop) return <Redirect href={serverStop.verdict === 'RED_FLAG' ? '/report/urgent' : '/report/unclear'} />;
  // typed words opened a fixed question the patient has not tapped since: it is asked before anything that needs SAFE
  const open = confirmed?.intakeId ? holds[confirmed.intakeId] ?? [] : [];
  if (open.includes(UNMAPPED)) return <Redirect href="/report/urgent" />;
  if (open.length > 0) return <Redirect href={`/report/danger?review=${open[0]}` as never} />;
  if (rechecking) return <AppText>Saving and verifying safety answers…</AppText>;
  if (isSafe(verdict)) {
    if (!confirmed || confirmed.fingerprint !== fingerprint || confirmed.answers !== answers
      || confirmed.movements !== movements || confirmed.selection !== selection) return <AppText>Verifying saved safety answers…</AppText>;
    if (routineOnly && level !== 'ROUTINE') return <Redirect href="/report/result" />;
    return <>{children}</>;
  }
  if (verdict === null) return <Redirect href="/report/danger" />;
  return <Redirect href={routeAfterGate(verdict, reaskDone) as never} />;
}
