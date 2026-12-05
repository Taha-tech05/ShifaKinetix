// Muscle narrowing on the 3D body in every region, not only the shoulder (2026-12-05). Before: in regions with only a few
// structure-type questions, plain "No" answers ended the step as "unclear" and the muscle questions were never asked, so nothing
// on the body narrowed. Now an answered-but-unclear structure step goes on to the muscle questions, and the still body frames
// the possible muscles. Fictional input only. Draft, awaiting clinician review.
import { areaStage } from '../src/movement/stillStage';
import { discriminatorIds } from '../src/narrowing/bank';
import { evaluateLive } from '../src/narrowing/live';
import { expandStructureIds, muscleName, structureIdsOf } from '../src/narrowing/muscles';
import { meshNamesOfStructuresIn } from '../src/regions/regionMap';
import { structureIds } from '../src/narrowing/structureBank';
import { sideOfRegion } from '../src/regions/labels';
import { mapOf } from '../src/regions/maps';
import { REGION_KEYS } from '../src/regions/registry';

const answer = (questionId: string, value: boolean) => ({ questionId, type: 'yesno' as const, value, state: 'answered' as const });

describe.each(REGION_KEYS.filter((r) => r !== 'shoulder'))('%s', (region) => {
  const spot = mapOf(region).regions[0];
  const base = { layer: 'muscle', regionId: spot.id, subRegionId: Object.keys(spot.subRegions)[0], point: { x: 0, y: 0, z: 0 },
    hitMeshName: null, depthAnswer: null, movementResults: [] };
  const noToEveryStructureQuestion = structureIds(region).map((id) => answer(id, false));

  it('after plain "No" structure answers the muscle questions follow and the possible muscles narrow', () => {
    const afterStructure = evaluateLive({ ...base, answers: noToEveryStructureQuestion } as never, 'exact');
    expect(afterStructure.outcome).toBe('pending');
    expect(afterStructure.muscleAllowed).toBe(true);
    const afterMuscle = evaluateLive({ ...base, answers: [...noToEveryStructureQuestion, answer(discriminatorIds(region)[0], true)] } as never, 'exact');
    expect(afterMuscle.candidates.length).toBeGreaterThan(0);
  });

  it('the still body tints the possible muscles on the muscle layer and frames them', () => {
    const live = evaluateLive({ ...base, answers: [...noToEveryStructureQuestion, answer(discriminatorIds(region)[0], true)] } as never, 'exact');
    const side = sideOfRegion(spot.id);
    const ids = expandStructureIds(region, live.candidates.map((c) => c.muscleId), side);
    const levels = Object.fromEntries(ids.map((id) => [id, 'moderate' as const]));
    const stage = areaStage(region, side ?? 'right', 'male', ids, 'q', levels);
    expect(stage.still?.tintNames.length).toBeGreaterThan(0);
    expect(stage.still?.layer).toBe('muscle');
    expect(stage.still?.focusTint).toBe(true);
    expect(stage.still?.tintLevels).toBeUndefined(); // one even, clearly visible tint; the level is in the label
    expect(new Set(stage.still?.tintNames).size).toBeGreaterThan(1); // every possible muscle, not only the tapped one
  });

  it("the still body names every possible muscle with its level (Taha's decision, 2026-12-05)", () => {
    const live = evaluateLive({ ...base, answers: [...noToEveryStructureQuestion, answer(discriminatorIds(region)[0], true)] } as never, 'exact');
    const side = sideOfRegion(spot.id);
    const labels = live.candidates.map((c) => ({ id: c.muscleId, name: muscleName(c.muscleId, region),
      meshNames: meshNamesOfStructuresIn(region, structureIdsOf(region, c.muscleId, side)), level: c.band }));
    const ids = expandStructureIds(region, live.candidates.map((c) => c.muscleId), side);
    const stage = areaStage(region, side ?? 'right', 'male', ids, 'q', Object.fromEntries(ids.map((id) => [id, 'moderate' as const])), labels);
    expect(stage.still?.labels?.map((l) => l.id)).toEqual(live.candidates.map((c) => c.muscleId));
    for (const l of stage.still?.labels ?? []) {
      expect(l.name).not.toBe(l.id); // a readable name, not an id
      expect(l.meshNames.length).toBeGreaterThan(0); // something on the body to point at
      expect(['low', 'moderate', 'higher']).toContain(l.level);
    }
  });

  it('only "Not sure" answers still end as unclear: no muscle is forced', () => {
    const unsure = structureIds(region).map((questionId) => ({ questionId, type: 'yesno' as const, value: null, state: 'unknown' as const }));
    const s = evaluateLive({ ...base, answers: unsure } as never, 'exact');
    expect(s.muscleAllowed).toBe(false);
  });
});

it('a tapped bone with no candidates keeps its own layer (no levels, no forced muscle layer)', () => {
  const stage = areaStage('knee', 'right', 'male', ['patella'], 'q', {});
  expect(stage.still?.layer).toBeUndefined();
  expect(stage.still?.focusTint).toBeUndefined();
});

// Lower back, as tested on the phone (2026-12-05): during the structure-type questions the levels cannot move (those questions
// decide muscle, bone or nerve), so the body names nothing then; once the muscle questions start the names come with levels that
// follow the answers. With a bone-led structure step the flow stops and no muscle is shown at all.
describe('lower back: levels follow the muscle answers', () => {
  const base = { layer: 'muscle', regionId: 'lumbar', subRegionId: 'low_back_centre', point: { x: 0, y: 0, z: 0 }, hitMeshName: null, depthAnswer: null, movementResults: [] };
  const noStructure = structureIds('lumbar').map((id) => answer(id, false));
  const levelsAfter = (yes: string[]) => {
    const muscle = discriminatorIds('lumbar').filter((q) => yes.includes(q) || q === 'Q_LB_SIDE').map((q) => answer(q, yes.includes(q)));
    return evaluateLive({ ...base, answers: [...noStructure, ...muscle] } as never, 'exact').candidates.map((c) => c.band);
  };

  it('the levels rise as matching answers come in', () => {
    expect(levelsAfter([])).not.toContain('higher');
    expect(levelsAfter(['Q_LB_CENTRE'])).toContain('moderate');
    expect(levelsAfter(['Q_LB_CENTRE', 'Q_LB_ARCH'])).toContain('higher');
  });

  it('a bone-led structure step stops before any muscle question and shows no muscle', () => {
    const bone = ['Q_ST_BONE_POINT', 'Q_ST_NIGHT'];
    const s = evaluateLive({ ...base, answers: structureIds('lumbar').map((id) => answer(id, bone.includes(id))) } as never, 'exact');
    expect(s.muscleAllowed).toBe(false);
    expect(s.stop).toBe(true);
    expect(s.candidates).toEqual([]);
  });
});
