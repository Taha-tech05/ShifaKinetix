// A region that is not enabled (or unknown) can never reach SAFE-only screens, narrowing or the chat.
// Entry points covered: SafeGuard, runNarrowing, the live chat flow, the store gate, the report layout (deep links), the dev seed screen.
jest.mock('../src/ui/SceneHost', () => ({ SceneHost: () => null }));
jest.mock('expo-router', () => {
  const { createElement } = require('react');
  return { Redirect: (props: { href: string }) => createElement('Redirect', props), Stack: () => createElement('Stack'), useSegments: () => mockSegments };
});
import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import ReportLayout from '../src/app/report/_layout';
import { SafeGuard } from '../src/flow/SafeGuard';
import { runNarrowing } from '../src/flow/intake';
import { goBack, seedLiveState, submitMovement, submitQuestion } from '../src/flow/live';
import { applySeed } from '../src/dev/seedSession';
import { REGIONS, REGION_KEYS, REGION_UNAVAILABLE_ROUTE, regionIdFor } from '../src/regions/registry';
import type { RegionKey } from '../src/regions/registry';
import type { BodySelection } from '../src/regions/types';
import { narrowingInputFrom, useSession } from '../src/store/session';
import { lowRiskAnswers } from './support/safetyAnswers';
import { onlyEnabled } from './support/regions';

let mockSegments: string[] = ['report', 'confirm'];
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const spot = (regionId: string): BodySelection => ({ regionId, subRegionId: 'front', point: { x: 0, y: 1, z: 0 }, layer: 'muscle', hitStructure: null });
const idOf = (key: RegionKey) => (REGIONS[key].sided ? regionIdFor(key, 'left') : key);
onlyEnabled('shoulder'); // the guard is tested with every other region switched off
const DISABLED = REGION_KEYS.filter((k) => !REGIONS[k].enabled);
/** Region ids that are not enabled: every disabled region plus ids the registry does not know. */
const BLOCKED_IDS = [...DISABLED.map(idOf), 'typo_left', 'shoulder', 'neck_left', ''];
const forgeSafe = (regionId: string) => {
  useSession.getState().reset();
  useSession.setState({ mode: 'region', selection: spot(regionId), gateVerdict: 'SAFE', gateOutput: { verdict: 'SAFE', level: 'ROUTINE', score: 0, firedRules: [] } });
};
const redirects = (tree: ReturnType<typeof create>) => tree.root.findAll((n: ReactTestInstance) => (n.type as unknown) === 'Redirect').map((n) => n.props.href as string);
const mounted: ReturnType<typeof create>[] = [];
const render = (el: React.ReactElement) => { let tree!: ReturnType<typeof create>; act(() => { tree = create(el); }); mounted.push(tree); return tree; };

beforeEach(() => { useSession.getState().reset(); });
afterEach(() => { act(() => { while (mounted.length) mounted.pop()!.unmount(); }); });

describe('SafeGuard', () => {
  it.each(BLOCKED_IDS)('region %p with a forged SAFE verdict gets the stop screen, never the content', (regionId) => {
    forgeSafe(regionId);
    const tree = render(<SafeGuard>{'protected content' as unknown as React.ReactNode}</SafeGuard>);
    expect(redirects(tree)).toEqual([REGION_UNAVAILABLE_ROUTE]);
    expect(JSON.stringify(tree.toJSON())).not.toContain('protected content');
  });

  it('every other verdict also goes to the stop screen first for such a region', () => {
    for (const verdict of ['RED_FLAG', 'CLARIFY'] as const) {
      forgeSafe('knee_left');
      act(() => useSession.setState({ gateVerdict: verdict, gateOutput: null }));
      expect(redirects(render(<SafeGuard>{'x' as unknown as React.ReactNode}</SafeGuard>))).toEqual([REGION_UNAVAILABLE_ROUTE]);
    }
  });
});

describe('narrowing', () => {
  it.each(BLOCKED_IDS)('region %p: runNarrowing, narrowingInputFrom and seedLiveState give nothing', (regionId) => {
    forgeSafe(regionId);
    const state = useSession.getState();
    expect(runNarrowing(state)).toBeNull();
    expect(narrowingInputFrom(state)).toBeNull();
    expect(seedLiveState()).toBeNull();
  });

  it('the shoulder still narrows (same forged SAFE state)', () => {
    forgeSafe('shoulder_right');
    expect(narrowingInputFrom(useSession.getState())).not.toBeNull();
    expect(runNarrowing(useSession.getState())).not.toBeNull();
  });
});

describe('the gate and the chat flow', () => {
  it.each(BLOCKED_IDS)('region %p: runGate never returns SAFE, even with all low-risk shoulder answers', (regionId) => {
    forgeSafe(regionId);
    for (const a of lowRiskAnswers()) useSession.getState().recordAnswer(a);
    expect(useSession.getState().runGate()).not.toBe('SAFE');
    expect(useSession.getState().gateVerdict).toBeNull();
    expect(useSession.getState().gateOutput).toBeNull();
  });

  it.each(BLOCKED_IDS)('region %p: an answer, a movement or "back" stops at the stop screen with no narrowing', (regionId) => {
    forgeSafe(regionId);
    const answer = submitQuestion({ questionId: 'Q_BASICS_HOW', type: 'chooseone', value: 'slowly', state: 'answered' });
    const moved = submitMovement({ movementId: 'sideways_raise', painful: false, weak: false, unableToDo: false, measuredAngle: null, state: 'done' }, 'ok');
    for (const out of [answer, moved]) {
      expect(out.verdict).not.toBe('SAFE');
      expect(out.route).toBe(REGION_UNAVAILABLE_ROUTE);
      expect(out.state).toBeNull();
    }
    expect(useSession.getState().narrowingTrail).toEqual([]);
    expect(useSession.getState().liveState).toBeNull();
    expect(goBack().state).toBeNull();
  });
});

describe('deep links: the report layout', () => {
  const FLOW = ['confirm', 'basics', 'danger', 'reask', 'safe', 'movement', 'result', 'followup', 'feel', 'choice', 'assistant', 'urgent', 'unclear'];
  const open = (leaf: string) => { mockSegments = ['report', leaf]; return redirects(render(<ReportLayout />)); };

  it.each(BLOCKED_IDS)('region %p: every flow screen redirects to the stop screen', (regionId) => {
    forgeSafe(regionId);
    for (const leaf of FLOW) expect(open(leaf)).toEqual([REGION_UNAVAILABLE_ROUTE]);
  });

  it('a screen added later is blocked by default (the layout only lists what stays open)', () => {
    forgeSafe('knee_left');
    expect(open('some-new-screen')).toEqual([REGION_UNAVAILABLE_ROUTE]);
  });

  it('picking another spot, and the stop screen itself, stay open', () => {
    forgeSafe('knee_left');
    for (const leaf of ['intro', 'sex', 'fork', 'body', 'region-unavailable', 'doctor']) expect(open(leaf)).toEqual([]);
  });

  it('the shoulder opens every flow screen as before', () => {
    forgeSafe('shoulder_left');
    for (const leaf of [...FLOW, 'body', 'fork']) expect(open(leaf)).toEqual([]);
  });
});

describe('dev seed screen', () => {
  it.each([...DISABLED, 'typo' as const])('region %p: no forced SAFE, no answers, goes to the stop screen', (region) => {
    const to = applySeed({ region, side: 'left', moves: 'sideways_raise:pain', qs: 'Q_DQ_NIGHT:yes', to: '/report/result' });
    expect(to).toBe(REGION_UNAVAILABLE_ROUTE);
    const s = useSession.getState();
    expect(s.gateVerdict).toBeNull();
    expect(s.gateOutput).toBeNull();
    expect(s.answers).toEqual([]);
    expect(s.movementResults).toEqual([]);
    expect(narrowingInputFrom(s)).toBeNull();
  });

  it('the shoulder seeds as before (default region, SAFE, the requested route)', () => {
    expect(applySeed({ side: 'left', to: '/report/result' })).toBe('/report/result');
    expect(useSession.getState().gateVerdict).toBe('SAFE');
    expect(useSession.getState().selection?.regionId).toBe('shoulder_left');
    expect(applySeed({ region: 'shoulder', side: 'right' })).toBe('/report/movement');
  });
});
