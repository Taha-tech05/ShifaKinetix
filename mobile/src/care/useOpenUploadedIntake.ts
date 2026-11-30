import { useEffect, useState } from 'react';
import { useServer } from '../server/connection';
import { openAssessmentId } from './phoneAssessment';

/**
 * The assessment that is open on this phone AND confirmed by the server in this run, or null. Typed words must never be attached to
 * another assessment, so the latest upload is not used on its own: after a failed upload it is an older one. Undefined while the
 * phone is still looking.
 */
export function useOpenUploadedIntake(): string | null | undefined {
  const uploaded = useServer((s) => s.recentIntakeIds);
  const [open, setOpen] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void openAssessmentId().then((id) => { if (live) setOpen(id); });
    return () => { live = false; };
  }, [uploaded]);
  if (open === undefined) return undefined;
  return open !== null && uploaded.includes(open) ? open : null;
}
