// Mode A: the nine regions with no guided movements are narrowed by questions only, and what the questions cannot separate goes
// to a doctor. Real narrowing data for every region.
import { doctorIsMainAction, mainActionText, questionsOnly, suggestDoctorLive } from '../src/app/report/result';
import type { LiveState } from '../src/narrowing/live';
import type { Answer } from '../src/gate/evaluate';
import { discriminatorIds, supportsOf } from '../src/narrowing/bank';
import { NARROWING } from '../src/narrowing/config';
import { evaluateLive } from '../src/narrowing/live';
import { movementsFor } from '../src/movement/regionMovements';
import { liveSteps } from '../src/flow/live';
import { mapOf } from '../src/regions/maps';
import { REGION_KEYS } from '../src/regions/registry';
import type { RegionKey } from '../src/regions/registry';
import { useSession } from '../src/store/session';

const FLAGSHIPS: RegionKey[] = ['shoulder', 'knee', 'ankle', 'lumbar'];
const NINE = REGION_KEYS.filter((k) => !FLAGSHIPS.includes(k));
const input = (key: RegionKey, subRegionId: string, answers: Answer[]) => ({
  layer: 'muscle' as const, regionId: mapOf(key).regions[0].id, subRegionId: subRegionId as never, point: { x: 0, y: 0, z: 0 },
  hitMeshName: null, depthAnswer: null, movementResults: [], answers,
});
const unsure = (id: string): Answer => ({ questionId: id, type: 'yesno', state: 'unknown', value: null });

test('exactly the nine regions outside the four flagships are narrowed by questions only', () => {
  expect(REGION_KEYS.filter(questionsOnly).sort()).toEqual([...NINE].sort());
  for (const key of FLAGSHIPS) expect(movementsFor(key).length).toBeGreaterThan(0);
});

describe.each(NINE)('%s', (key) => {
  test('the live flow asks no movement', () => {
    useSession.getState().reset();
    useSession.getState().setSelection({ regionId: mapOf(key).regions[0].id, subRegionId: mapOf(key).subRegions[0].id,
      point: { x: 0, y: 0, z: 0 }, layer: 'muscle', hitStructure: null });
    for (const mode of ['region', 'exact'] as const) expect(liveSteps(mode).filter((s) => s.kind === 'movement')).toEqual([]);
    useSession.getState().reset();
  });

  // the tapped spot gives a small starting score: it must never separate muscles on its own
  test.each(mapOf(key).subRegions.map((s) => s.id))('with every question not sure, tapped at %s, a doctor is the answer', (sub) => {
    const state = evaluateLive(input(key, sub, discriminatorIds(key).map(unsure)));
    expect(suggestDoctorLive(state)).toBe(true);
  });

  test('muscles with the same question answers are never shown as one clear muscle', () => {
    for (const id of discriminatorIds(key)) {
      if (supportsOf(id, 'right', key).length < 2) continue;
      for (const sub of mapOf(key).subRegions) {
        const state = evaluateLive(input(key, sub.id, [{ questionId: id, type: 'yesno', state: 'answered', value: true }]));
        // the muscles one yes speaks for stay together, or the result goes to a doctor
        if (!suggestDoctorLive(state)) {
          const [top, next] = state.candidates;
          expect(next).toBeUndefined();
          expect(top.matched).toContain(id);
        }
      }
    }
  });
});

test('the tapped-spot starting scores differ by less than the margin that separates two muscles', () => {
  const priors = Object.values(NARROWING.priors);
  expect(Math.max(...priors) - Math.min(...priors)).toBeLessThan(NARROWING.leadMargin);
});

const result = (over: object) => ({ outcome: 'muscle', cluster: false, candidates: [], categoryResult: null, ...over }) as unknown as LiveState;
const cluster = result({ cluster: true, candidates: [{ muscleId: 'a', band: 'higher' }, { muscleId: 'b', band: 'higher' }] });

test('a "not a muscle problem" or unclear category result is not "could not tell these apart": it keeps its own text and the physio button', () => {
  for (const categoryResult of ['JOINT', 'UNCLEAR']) {
    expect(doctorIsMainAction(result({ outcome: 'category', categoryResult }), NINE[0])).toBe(false);
  }
});

test('muscles the questions cannot separate: a doctor is the main action and the text says why', () => {
  expect(doctorIsMainAction(cluster, NINE[0])).toBe(true);
  expect(mainActionText(cluster)).toBe('result.questionsCannotSeparate');
  expect(doctorIsMainAction(cluster, 'knee')).toBe(false);
});

test('with no muscles at all a doctor stays the main action, without claiming there were muscles to tell apart', () => {
  expect(doctorIsMainAction(result({}), NINE[0])).toBe(true);
  expect(mainActionText(result({}))).toBe('result.suggestDoctor');
});
