// Every enabled region, end to end on the phone side: the real SQLite store and safety session, the region's own red-flag questions
// answered on the low-risk path until SAFE, then the live movements and questions until the flow ends, then the ordered upload events.
// With EVENTS_OUT=<file> the events are also written out, so they can be replayed against the real server.
// Fictional answers only. Demo only, not for real patients.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from './sqlite';
import { dangerQuestions } from '../src/flow/dangerQuestions';
import { liveSteps, nextStepIndex, submitMovement, submitQuestion } from '../src/flow/live';
import type { LiveOutcome } from '../src/flow/live';
import { bankFor } from '../src/gate/evaluate';
import type { Question, SafetyAnswer } from '../src/gate/evaluate';
import { nextSafetyStep } from '../src/gate/safetyFlow';
import { SafetySession, safetySnapshot } from '../src/gate/safetySession';
import { withMovementUncertainty } from '../src/gate/sessionEvaluator';
import { structuredGateInputs } from '../src/flow/gateInputs';
import { movementsFor } from '../src/movement/regionMovements';
import { locationFields } from '../src/movement/painZones';
import { buildMovementResult } from '../src/movement/result';
import { muscleName, structureIdsOf } from '../src/narrowing/muscles';
import { discriminatorIds } from '../src/narrowing/bank';
import { structureIds } from '../src/narrowing/structureBank';
import { REGION_NARROWING } from '../src/narrowing/regionData';
import { sideOfRegion } from '../src/regions/labels';
import { mapOf } from '../src/regions/maps';
import { REGION_KEYS, REGIONS, regionIdFor } from '../src/regions/registry';
import type { RegionKey } from '../src/regions/registry';
import { useSession } from '../src/store/session';

const WITH_MOVEMENTS: RegionKey[] = ['shoulder', 'knee', 'ankle', 'lumbar'];
const exported: Record<string, unknown[]> = {};

/** An answer that raises nothing: not a danger answer, and small where it is a number. */
function lowRisk(q: Question): SafetyAnswer['value'] {
  const danger = (q as Question & { dangerAnswers?: unknown[] }).dangerAnswers ?? [];
  if (q.type === 'yesno') return danger.includes(false) ? true : false;
  if (q.type === 'choice') return (q.options ?? []).map((o) => o.value).find((v) => !danger.includes(v)) ?? q.options![0].value;
  return Math.max(q.min ?? 0, 3);
}

const idOf = (key: RegionKey) => (REGIONS[key].sided ? regionIdFor(key, 'left') : key);

afterAll(() => {
  if (process.env.EVENTS_OUT) writeFileSync(process.env.EVENTS_OUT, JSON.stringify(exported));
});

describe.each(REGION_KEYS)('%s: the whole phone flow', (key) => {
  it('runs from its own red-flag questions to a result, and queues events that carry its region', async () => {
    const { db, store } = openDatabase(join(mkdtempSync(join(tmpdir(), 'shifakinetix-all-')), 'intake.db'));
    await store.initialize();
    useSession.getState().reset();
    useSession.getState().setMode('region');
    const map = mapOf(key);
    const regionId = idOf(key);
    const sub = map.subRegions.find((s) => (map.regions.find((r) => r.id === regionId)!.subRegions[s.id]?.length ?? 0) > 0)!.id;
    useSession.getState().setSelection({ regionId, subRegionId: sub, point: { x: 0, y: 1, z: 0 }, layer: 'muscle', hitStructure: null });

    // the safety wording the screens show is this region's own bank, question for question
    const bank = bankFor(key)!;
    expect(dangerQuestions(regionId).map((q) => [q.questionId, q.text])).toEqual(bank.questions.map((q) => [q.questionId, q.wording]));

    const session = new SafetySession(store);
    await session.start(`flow-${key}`);
    let output = await session.checkpoint();
    for (let i = 0; i < 60; i += 1) {
      const s = useSession.getState();
      const input = withMovementUncertainty([...s.answers, ...structuredGateInputs(s.answers, s.movementResults)], s.movementResults);
      const step = nextSafetyStep(input, output, key);
      if (step.kind === 'route') { expect(step.to).toBe('/report/safe'); break; }
      const answer: SafetyAnswer = step.kind === 'prefill' ? step.answer
        : { questionId: step.question.questionId, type: step.question.type as SafetyAnswer['type'], value: lowRisk(step.question), state: 'answered' };
      output = await session.save(answer);
    }
    expect(output.verdict).toBe('SAFE');

    // the live part: every step belongs to this region, and only four regions ever ask for a movement
    const steps = liveSteps('region');
    const allowed = new Set([...structureIds(key), ...discriminatorIds(key), ...movementsFor(key).map((m) => m.id)]);
    expect(steps.every((s) => allowed.has(s.id))).toBe(true);
    expect(steps.some((s) => s.kind === 'movement')).toBe(WITH_MOVEMENTS.includes(key) && output.level !== 'SOON');

    let index = 0;
    let last: LiveOutcome | null = null;
    for (let i = 0; i < 60; i += 1) {
      const step = steps[index];
      if (step.kind === 'movement') {
        const movement = movementsFor(key).find((m) => m.id === step.id)!;
        const zone = movement.pain_zones?.find((z) => (z.subRegions?.length ?? 0) > 0);
        last = submitMovement({ ...buildMovementResult(step.id, { kind: 'felt', pain: true, weak: false, couldNot: false }),
          ...(zone ? locationFields(key, { state: 'answered', zones: [zone.id] }) : {}) }, 'pain');
        if (zone) expect(useSession.getState().movementResults.at(-1)).toMatchObject({ painZonesState: 'answered', painZones: [zone.id] });
      } else {
        last = submitQuestion({ questionId: step.id, type: 'yesno', value: step.kind === 'question', state: 'answered' });
      }
      // an ordinary narrowing answer may legitimately raise the care level; it must never be lost silently
      if (last.route) break;
      const next = nextStepIndex('region', index, last);
      if (next === null) break;
      index = next;
    }
    expect(last).not.toBeNull();
    expect(last!.route).toBeNull();
    const state = last!.state!;
    expect(state.provisional).toBe(false);
    if (state.outcome === 'muscle') {
      expect(state.candidates.length).toBeGreaterThan(0);
      const known = new Set(key === 'shoulder' ? Object.keys(map.structures) : REGION_NARROWING[key]!.muscles.map((m) => m.id));
      for (const c of state.candidates) {
        expect(known.has(c.muscleId)).toBe(true);
        expect(muscleName(c.muscleId, key)).not.toBe(c.muscleId);
        expect(structureIdsOf(key, c.muscleId, sideOfRegion(regionId)).length).toBeGreaterThan(0);
      }
    } else {
      expect(state.categoryResult).not.toBeNull();
    }

    await store.saveContext(`flow-${key}`, safetySnapshot(useSession.getState()));
    const events: unknown[] = [];
    await store.syncOrdered(`flow-${key}`, 'test-identity', async (event) => { events.push(event); });
    expect(events.length).toBeGreaterThan(0);
    for (const event of events as { region?: string }[]) expect(event.region).toBe(key === 'shoulder' ? undefined : key);
    exported[key] = events;
    session.dispose();
    db.close();
  });
});
