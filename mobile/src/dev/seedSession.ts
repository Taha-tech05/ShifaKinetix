// DEV ONLY seeding logic (used by app/dev/seed.tsx, in its own file so it can be tested).
// A seeded session goes through the region registry like any other: a region that is not enabled is NEVER given a SAFE verdict,
// answers or movements. It is sent to the neutral stop screen instead.
import type { Language } from '../i18n';
import { submitMovement, submitQuestion } from '../flow/live';
import { buildMovementResult } from '../movement/result';
import type { Feel } from '../movement/result';
import { discriminatorQuestions } from '../narrowing/bank';
import { structureQuestions } from '../narrowing/structureBank';
import { answered, unknown } from '../questions/answer';
import { isSelectionBlocked } from '../regions/guard';
import { REGION_UNAVAILABLE_ROUTE } from '../regions/registry';
import type { SubRegionId } from '../regions/types';
import { useSession } from '../store/session';
import { useSettings } from '../store/settings';

const FEEL: Record<string, Feel> = {
  pain: { kind: 'felt', pain: true, weak: false, couldNot: false },
  weak: { kind: 'felt', pain: false, weak: true, couldNot: false },
  no: { kind: 'felt', pain: false, weak: false, couldNot: false },
  unsure: { kind: 'unsure' },
  skip: { kind: 'skip' },
};

export type SeedParams = { region?: string; side?: string; sub?: string; mode?: string; lang?: string; moves?: string; qs?: string; to?: string };

/** Prepares the session and returns where to go. `region` defaults to "shoulder"; any region that is not enabled stops at the stop screen. */
export function applySeed(p: SeedParams): string {
  const s = useSession.getState();
  s.reset();
  const side = p.side === 'left' ? 'left' : 'right';
  const selection = { regionId: `${p.region ?? 'shoulder'}_${side}`, subRegionId: (p.sub as SubRegionId) ?? 'top', point: { x: side === 'left' ? 0.17 : -0.17, y: 1.4, z: -0.03 }, hitStructure: null, layer: 'muscle' as const };
  s.setSelection(selection);
  s.setMode(p.mode === 'exact' ? 'exact' : 'region');
  if (isSelectionBlocked(selection)) return REGION_UNAVAILABLE_ROUTE; // no forced verdict, no answers, no movements
  useSession.setState({ gateOutput: { verdict: 'SAFE', level: 'ROUTINE', score: 0, firedRules: [] }, gateVerdict: 'SAFE' });
  if (p.lang === 'ur' || p.lang === 'roman' || p.lang === 'en') {
    useSettings.getState().chooseLanguage(p.lang as Language);
  }
  for (const item of (p.moves ?? '').split(',').filter(Boolean)) {
    const [id, feel] = item.split(':');
    submitMovement(buildMovementResult(id, FEEL[feel] ?? FEEL.skip), feel);
  }
  const qs = [...structureQuestions(), ...discriminatorQuestions()];
  for (const item of (p.qs ?? '').split(',').filter(Boolean)) {
    const [id, a] = item.split(':');
    const q = qs.find((x) => x.questionId === id);
    if (q) submitQuestion(a === 'yes' ? answered(q, true) : a === 'no' ? answered(q, false) : unknown(q));
  }
  return p.to ?? '/report/movement';
}
