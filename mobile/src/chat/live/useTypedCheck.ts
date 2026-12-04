import { useEffect, useState } from 'react';
import type { TKey } from '../../i18n';
import { canCheckLang, canCheckTyped } from '../../description/localDetector';
import { regionKeyOf } from '../../regions/registry';
import { useServer } from '../../server/connection';
import { ApiClient } from '../../storage/apiClient';
import { useSettings } from '../../store/settings';
import type { ChatQuestion } from '../types';
import { defaultWriteInDeps, matchable, useWriteIn } from './writeInFlow';

/** How often the server is asked again while it cannot be reached. */
export const RECHECK_MS = 10_000;

/**
 * Can typed words be checked right now? Null: nothing the app knows of stops it. Otherwise the sentence to show BEFORE the patient
 * types, while typing is off. Buttons, questions and the phone's gate never depend on this. `active` is false wherever typed text is not
 * allowed anyway (for example, not a fixed safety question): then nothing is read and nothing is sent.
 */
export function useTypedCheck(active: boolean, question: ChatQuestion | null, regionId?: string | null): TKey | null {
  const questionId = question?.id ?? null;
  const api = useServer((s) => (s.status === 'connected' && s.identity?.role === 'patient' ? s.api : null));
  const uploaded = useServer((s) => s.recentIntakeIds);
  const language = useSettings((s) => s.language ?? 'en');
  const unreachable = useWriteIn((s) => s.unreachable);
  const down = !!api && unreachable === api;
  const [record, setRecord] = useState<{ key: string; missing: boolean } | null>(null);
  const key = `${questionId ?? ''}|${uploaded.join(',')}`;

  useEffect(() => {
    if (!active || !api || uploaded.length === 0) return;
    let alive = true;
    void defaultWriteInDeps().then((d) => { if (alive) setRecord({ key, missing: !d.intakeId }); });
    return () => { alive = false; };
  }, [active, api, uploaded, key]);

  // the way back after "cannot reach": the server answers /health again (no patient words or answers are sent)
  useEffect(() => {
    if (!active || !down || !api) return;
    const timer = setInterval(() => {
      // the address was already accepted when this connection was made
      void ApiClient.health(api.baseUrl, fetch, true).then(() => {
        if (useWriteIn.getState().unreachable === api) useWriteIn.getState().setUnreachable(null);
      }, () => undefined);
    }, RECHECK_MS);
    return () => clearInterval(timer);
  }, [active, down, api]);

  if (!active) return null;
  // the server's matcher knows only the fixed safety questions (it answers 422 for any other), so nothing else is offered typing
  if (question && (question.type !== 'red_flag' || !matchable(question))) return 'care.typedOffNotForThis';
  // an area whose typed words cannot be checked for danger signs gets no typing at all (an unknown area is left to the other guards)
  const area = regionId ? regionKeyOf(regionId) : null;
  if (area && !canCheckTyped(area)) return 'care.typedOffArea';
  if (area && !canCheckLang(area, language)) return 'care.typedOffLanguage';
  if (!api) return 'care.typedOffNotConnected';
  if (down) return 'care.typedOffUnreachable';
  if (uploaded.length === 0 || (record?.key === key && record.missing)) return 'care.typedOffNoRecord';
  return null;
}
