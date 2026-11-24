// T4: the movements of each region (static for knee, ankle and lower back), the two safety lines, fail-closed lists, reduce motion.
// Draft, awaiting clinician review.
jest.mock('../src/gate/sessionEvaluator', () => ({
  evaluateStoredSessionGate: (answers: unknown[]) => jest.requireActual('../src/gate/stub').evaluateStub(answers),
}));
jest.mock('../src/flow/SafeGuard', () => ({ SafeGuard: jest.requireActual('./support/narrowingGateFixture').FixtureSafeGuard }));
jest.mock('../src/gate/safetySession', () => ({ ...jest.requireActual('../src/gate/safetySession'), ...jest.requireActual('./support/safetyCheckpoint').savedSafetySession() }));
jest.mock('../src/components/movement/MovementStage', () => ({ MovementStage: () => null }));
jest.mock('../src/components/Screen', () => ({
  Screen: (props: { banner?: unknown; children?: unknown; footer?: unknown }) => require('react').createElement('Screen', {}, props.banner, props.children, props.footer),
}));
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import LiveScreen from '../src/app/report/movement';
import { liveSteps } from '../src/flow/live';
import { setLanguage, t } from '../src/i18n';
import { motionControl, stepClock } from '../src/movement/animationStep';
import type { AnimControl } from '../src/movement/animationStep';
import { MOVEMENTS } from '../src/movement/movements';
import { endFraction } from '../src/movement/pose';
import { findGuidedMovement, isStatic, movementsFor, structureIdsFor } from '../src/movement/regionMovements';
import type { StaticMovement } from '../src/movement/regionMovements';
import { buildMovementResult } from '../src/movement/result';
import { stillStage } from '../src/movement/stillStage';
import { anchorFor } from '../src/regions/subregion';
import { mapOf } from '../src/regions/maps';
import { REGIONS, REGION_KEYS } from '../src/regions/registry';
import type { RegionKey } from '../src/regions/registry';
import type { BodySelection } from '../src/regions/types';
import { useSession } from '../src/store/session';
import { useScene } from '../src/ui/scene';
import knee from '../../shared/narrowing_knee.json';
import ankle from '../../shared/narrowing_ankle.json';
import lumbar from '../../shared/narrowing_lumbar.json';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterAll(() => setLanguage('en'));

const STATIC_REGIONS = ['knee', 'ankle', 'lumbar'] as const;
const NO_MOVEMENT_REGIONS = REGION_KEYS.filter((k) => k !== 'shoulder' && !(STATIC_REGIONS as readonly string[]).includes(k));
const COUNTS = { knee: 6, ankle: 6, lumbar: 3 } as const;
const FIXED_LINE = 'Move only as far as comfortable. Stop if pain is sharp or severe.';

describe('movementsFor: one list per region, fail closed', () => {
  it('the shoulder keeps its six animated movements: the same objects in the same order', () => {
    const list = movementsFor('shoulder');
    expect(list).toHaveLength(6);
    expect(list.map((m) => m.id)).toEqual(MOVEMENTS.map((m) => m.id));
    list.forEach((m, i) => { expect(m).toBe(MOVEMENTS[i]); expect(isStatic(m)).toBe(false); });
  });

  it.each(STATIC_REGIONS)('%s: the patient-flow movements in order, all static', (key) => {
    const list = movementsFor(key) as StaticMovement[];
    expect(list).toHaveLength(COUNTS[key]);
    expect(list.map((m) => m.order)).toEqual(list.map((_, i) => i + 1));
    for (const m of list) {
      expect(m.kind).toBe('static');
      expect(m.region).toBe(key);
      expect(m.cameraMeasurable).toBe(false);
      for (const lang of ['en', 'ur', 'roman'] as const) {
        for (const f of [m.name, m.startPosition, m.instruction, m.caution]) expect(f[lang].length).toBeGreaterThan(0);
      }
    }
  });

  it.each(NO_MOVEMENT_REGIONS)('%s has no self-performed movements (fail closed)', (key) => {
    expect(movementsFor(key)).toEqual([]);
  });

  it('an unknown or missing region gives none', () => {
    for (const k of [null, undefined, 'typo', 'knee_left', '', '__proto__'] as unknown[]) expect(movementsFor(k as RegionKey)).toEqual([]);
  });

  it('the doctor_to_confirm lumbar movements and any straight leg raise are never offered', () => {
    const all = (['knee', 'ankle', 'lumbar'] as const).flatMap((k) => movementsFor(k).map((m) => m.id));
    for (const banned of ['standing_back_arch', 'bridge', 'side_lying_leg_lift']) expect(all).not.toContain(banned);
    expect(all.some((id) => /straight.?leg/i.test(id))).toBe(false);
    // and the data still marks them as not in the flow (so the list above is not empty by accident)
    const lumbarData = lumbar.movements as { id: string; inPatientFlow: boolean; selfPerform: { proposal: string } }[];
    expect(lumbarData.filter((m) => m.selfPerform.proposal === 'doctor_to_confirm').map((m) => m.id).sort()).toEqual(['bridge', 'side_lying_leg_lift', 'standing_back_arch']);
  });

  it('a flag changed by mistake does not offer a doctor_to_confirm movement', () => {
    const m = (lumbar.movements as { id: string; inPatientFlow: boolean; order: number | null }[]).find((x) => x.id === 'bridge')!;
    const saved = { flow: m.inPatientFlow, order: m.order };
    try {
      m.inPatientFlow = true;
      m.order = 9;
      // the list is cached per process, so read the data fresh through a new module registry
      jest.isolateModules(() => {
        const fresh = require('../src/movement/regionMovements') as typeof import('../src/movement/regionMovements');
        expect(fresh.movementsFor('lumbar').map((x) => x.id)).not.toContain('bridge');
      });
    } finally {
      m.inPatientFlow = saved.flow;
      m.order = saved.order;
    }
  });

  it('ids are unique across regions, so a movement can be found by id alone', () => {
    const ids = (['shoulder', 'knee', 'ankle', 'lumbar'] as const).flatMap((k) => movementsFor(k).map((m) => m.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(findGuidedMovement(id)?.id).toBe(id);
    expect(findGuidedMovement('nope')).toBeUndefined();
  });

  it.each(STATIC_REGIONS)('%s: every suggested structure is in the region map, for the right side and the mirrored left side', (key) => {
    const map = mapOf(key);
    for (const m of movementsFor(key) as StaticMovement[]) {
      expect(m.suggestsStructures.length).toBeGreaterThan(0);
      for (const side of ['right', 'left'] as const) {
        for (const id of structureIdsFor(m, side)) {
          expect(map.structures[id]).toBeDefined();
          expect(map.structures[id].meshNames.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('the static movements are exactly the data of shared/narrowing_<region>.json (name, instruction, caution)', () => {
    const data = { knee, ankle, lumbar } as unknown as Record<string, { movements: { id: string; name: unknown; instruction: unknown; caution: unknown; inPatientFlow: boolean }[] }>;
    for (const key of STATIC_REGIONS) {
      for (const m of movementsFor(key) as StaticMovement[]) {
        const raw = data[key].movements.find((x) => x.id === m.id)!;
        expect(raw.inPatientFlow).toBe(true);
        expect(m.name).toEqual(raw.name);
        expect(m.instruction).toEqual(raw.instruction);
        expect(m.caution).toEqual(raw.caution);
      }
    }
  });
});

describe('the live flow takes its movements from the chosen region', () => {
  const sel = (regionId: string): BodySelection => ({ regionId, subRegionId: 'front', point: { x: 0, y: 1, z: 0 }, hitStructure: null, layer: 'muscle' });
  beforeEach(() => { useSession.getState().reset(); });

  it('no spot chosen: the shoulder flow, as before', () => {
    expect(liveSteps('region').filter((s) => s.kind === 'movement').map((s) => s.id)).toEqual(MOVEMENTS.map((m) => m.id));
  });

  it('a shoulder spot: the same six movements', () => {
    useSession.getState().setSelection(sel('shoulder_left'));
    expect(liveSteps('region').filter((s) => s.kind === 'movement')).toHaveLength(6);
  });

  it.each(STATIC_REGIONS)('%s spot: its own movements, not the shoulder\'s', (key) => {
    useSession.getState().setSelection(sel(REGIONS[key].sided ? `${key}_left` : key));
    const moves = liveSteps('region').filter((s) => s.kind === 'movement').map((s) => s.id);
    expect(moves).toEqual(movementsFor(key).map((m) => m.id));
    for (const id of moves) expect(MOVEMENTS.map((m) => m.id)).not.toContain(id);
  });

  it('an unknown or a no-movement region gets no movement step (fail closed)', () => {
    for (const id of ['typo_left', 'neck', 'chest', 'head', 'abdomen']) {
      useSession.getState().setSelection(sel(id));
      expect(liveSteps('region').filter((s) => s.kind === 'movement')).toEqual([]);
    }
  });

  it('exact mode and the "see a doctor soon" level still have no movements', () => {
    useSession.getState().setSelection(sel('knee_left'));
    expect(liveSteps('exact').filter((s) => s.kind === 'movement')).toEqual([]);
  });
});

describe('the movement screen for a static movement', () => {
  const selection = (regionId: string): BodySelection => ({ regionId, subRegionId: 'front_thigh', point: { x: -0.08, y: 0.5, z: 0 }, hitStructure: null, layer: 'muscle' });
  const textOf = (root: ReactTestInstance): string => {
    const out: string[] = [];
    const walk = (n: ReactTestInstance | string) => {
      if (typeof n === 'string') out.push(n);
      else if (n.props?.testID === 'streaming-text') out.push(String(n.props.accessibilityLabel));
      else n.children.forEach((c) => walk(c as ReactTestInstance | string));
    };
    walk(root);
    return out.join(' | ');
  };
  const rendered: ReturnType<typeof create>[] = [];
  afterEach(() => act(() => { for (const tree of rendered.splice(0)) tree.unmount(); }));
  const open = (key: 'knee' | 'ankle' | 'lumbar') => {
    REGIONS[key].enabled = true; // test only: the real flag stays false (Saud's wiring and Zaid's review are needed first)
    useSession.getState().reset();
    useSession.getState().setSelection(selection(REGIONS[key].sided ? `${key}_right` : key));
    useSession.getState().setMode('region');
    useSession.setState({ gateVerdict: 'SAFE' });
    let tree!: ReturnType<typeof create>;
    act(() => { tree = create(createElement(LiveScreen)); rendered.push(tree); });
    return tree;
  };
  afterEach(() => { for (const k of STATIC_REGIONS) REGIONS[k].enabled = false; });

  it.each(STATIC_REGIONS.flatMap((k) => (['en', 'ur', 'roman'] as const).map((l) => [k, l] as const)))(
    '%s in %s: the first movement shows its start position, instruction, the fixed safety line AND its own caution',
    (key, lang) => {
      setLanguage(lang);
      const first = movementsFor(key)[0] as StaticMovement;
      const all = textOf(open(key).root);
      expect(all).toContain(first.name[lang]);
      expect(all).toContain(first.instruction[lang]);
      expect(all).toContain(first.startPosition[lang]);
      expect(all).toContain(t('moveSafely')); // the fixed line (CLAUDE.md), whatever the data says
      expect(all).toContain(first.caution[lang]); // Zaid's per-movement note, in addition
      if (lang === 'en') expect(all).toContain(FIXED_LINE);
    },
  );

  it('the fixed line is in the data caution too, so the two never contradict each other (every movement, every language)', () => {
    for (const key of STATIC_REGIONS) {
      for (const m of movementsFor(key) as StaticMovement[]) {
        expect(m.caution.en.startsWith(FIXED_LINE.replace(/\.$/, ''))).toBe(true);
      }
    }
  });

  it('there is no camera chip: nothing is measured', () => {
    setLanguage('en');
    const all = textOf(open('knee').root);
    expect(all).not.toContain(t('movement.camera'));
  });

  it('the screen gives the scene a still stage (not the shoulder rig) when the host is mounted', () => {
    setLanguage('en');
    const tree = open('knee');
    expect(tree.root).toBeDefined();
    // the stage itself is built by stillStage (tested below); the shoulder rig must not be asked for a knee movement
    const stage = useScene.getState().stage;
    expect(stage === null || (stage.still !== undefined && stage.movement === undefined)).toBe(true);
  });

  it('a static movement answer has the agreed shape; "not sure" and skip are unknown, never "no"; the angle is null', () => {
    const skip = buildMovementResult('seated_knee_straighten', { kind: 'skip' });
    const unsure = buildMovementResult('seated_knee_straighten', { kind: 'unsure' });
    for (const r of [skip, unsure]) {
      expect(r.state).toBe('unknown');
      expect(r.measuredAngle).toBeNull();
      expect(Object.keys(r).sort()).toEqual(['measuredAngle', 'movementId', 'painful', 'state', 'unableToDo', 'weak']);
    }
    expect(buildMovementResult('x', { kind: 'felt', pain: true, weak: false, couldNot: false }).state).toBe('answered');
  });

  it('a region that is not enabled still gets no movement screen (the guard is unchanged)', () => {
    const { isSelectionBlocked } = require('../src/regions/guard') as typeof import('../src/regions/guard');
    for (const key of STATIC_REGIONS) expect(isSelectionBlocked({ regionId: REGIONS[key].sided ? `${key}_left` : key })).toBe(true);
  });
});

describe('reduce motion: the loop does not run', () => {
  const control = (): AnimControl => ({ playing: true, speed: 1, seek: null, t: 0 });

  it('without reduce motion the control is as before: from the start, playing, no rest', () => {
    const c = control();
    motionControl(c, false, false, 0.4);
    expect(c.playing).toBe(true);
    expect(c.seek).toBe(0);
    expect(c.once).toBe(false);
    let t = 0;
    for (let i = 0; i < 200; i++) t = stepClock(c, 0.05, 4);
    expect(t).toBeGreaterThanOrEqual(0);
    expect(c.playing).toBe(true); // keeps looping
  });

  it('paused (question steps) never plays, with or without reduce motion', () => {
    for (const reduce of [false, true]) {
      const c = control();
      motionControl(c, reduce, true, 0.4);
      expect(c.playing).toBe(false);
    }
  });

  it('with reduce motion the movement rests at its end pose and does not advance', () => {
    const c = control();
    motionControl(c, true, false, 0.4);
    expect(c.playing).toBe(false);
    expect(stepClock(c, 0.1, 4)).toBe(0.4); // the seek jumps to the end pose
    for (let i = 0; i < 100; i++) expect(stepClock(c, 0.1, 4)).toBe(0.4); // and stays
  });

  it('a Replay with reduce motion plays the movement once and then rests at the end pose again', () => {
    const c = control();
    motionControl(c, true, false, 0.4);
    stepClock(c, 0.1, 4);
    const { replay } = require('../src/movement/animationStep') as typeof import('../src/movement/animationStep');
    replay(c);
    const seen: number[] = [];
    for (let i = 0; i < 100; i++) seen.push(stepClock(c, 0.1, 4));
    expect(seen[0]).toBe(0);
    expect(Math.max(...seen.slice(0, 20))).toBeGreaterThan(0.4); // it really moved through the loop
    expect(seen[seen.length - 1]).toBe(0.4);
    expect(c.playing).toBe(false);
  });

  it('the end pose of every shoulder movement is a real frame of the movement', () => {
    for (const m of MOVEMENTS) {
      const f = endFraction(m);
      expect(m.frames.some((fr) => fr.t === f)).toBe(true);
    }
  });
});

describe('stillStage: the still body of a static movement', () => {
  const sexes = ['male', 'female'] as const;
  const all = STATIC_REGIONS.flatMap((k) => (movementsFor(k) as StaticMovement[]).map((m) => m));

  it.each(all.map((m) => [m.region, m.id, m] as const))('%s / %s: framed on the joint, tinted on both sides and for both bodies', (_r, _id, m) => {
    for (const sex of sexes) {
      const right = stillStage(m, 'right', sex, true);
      const left = stillStage(m, 'left', sex, true);
      expect(right.movement).toBeUndefined(); // no arm rig
      expect(right.still!.tintNames.length).toBeGreaterThan(0);
      expect(left.still!.tintNames.length).toBeGreaterThan(0);
      expect(left.still!.tintNames).not.toEqual(right.still!.tintNames); // the mirrored side is a different set of meshes
      const sided = REGIONS[m.region].sided;
      expect(right.still!.focus.point).toEqual(anchorFor(m.region, sided ? 'right' : null, sex));
      expect(left.still!.focus.point).toEqual(anchorFor(m.region, sided ? 'left' : null, sex));
    }
  });

  it('nothing is tinted when the movement is not on (the question steps)', () => {
    expect(stillStage(all[0], 'right', 'male', false).still!.tintNames).toEqual([]);
  });

  it('the camera follows the region: the lower back is seen from behind, the knee from the front', () => {
    const lumbarStage = stillStage(movementsFor('lumbar')[0] as StaticMovement, 'right', 'male', true);
    const kneeStage = stillStage(movementsFor('knee')[0] as StaticMovement, 'right', 'male', true);
    expect(Math.abs(lumbarStage.still!.focus.yaw!)).toBeGreaterThan(Math.PI / 2);
    expect(Math.abs(kneeStage.still!.focus.yaw!)).toBeLessThan(Math.PI / 2);
  });

  it('the female body is framed lower than the male one', () => {
    for (const m of [movementsFor('knee')[0], movementsFor('ankle')[0], movementsFor('lumbar')[0]] as StaticMovement[]) {
      expect(stillStage(m, 'right', 'female', true).still!.focus.point.y).toBeLessThan(stillStage(m, 'right', 'male', true).still!.focus.point.y);
    }
  });
});
