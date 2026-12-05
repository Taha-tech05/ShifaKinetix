// The patient's final report as four cards (redesign, Taha 2026-12-05): care level and next step, structures that may be
// involved (each with a three-segment level meter: Low 1, Medium 2, High 3), the explanation, and a collapsed summary.
// Safety: no percent, no digits in the structure list, no condition name, no "injured/torn/diagnosed".
jest.mock('../src/gate/sessionEvaluator', () => ({
  evaluateStoredSessionGate: (answers: unknown[]) => jest.requireActual('../src/gate/stub').evaluateStub(answers),
}));
jest.mock('../src/flow/SafeGuard', () => ({ SafeGuard: jest.requireActual('./support/narrowingGateFixture').FixtureSafeGuard }));
jest.mock('../src/gate/safetySession', () => ({ ...jest.requireActual('../src/gate/safetySession'), ...jest.requireActual('./support/safetyCheckpoint').savedSafetySession() }));
jest.mock('../src/components/movement/MovementStage', () => ({ MovementStage: () => null }));
jest.mock('../src/components/Screen', () => ({
  Screen: (props: { banner?: unknown; children?: unknown; footer?: unknown }) => require('react').createElement('Screen', {}, props.banner, props.children, props.footer),
}));
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import Result from '../src/app/report/result';
import { LevelMeter } from '../src/care/report/LevelMeter';
import { StructureCard } from '../src/care/report/StructureCard';
import { submitMovement, submitQuestion } from '../src/flow/live';
import { setLanguage } from '../src/i18n';
import { buildMovementResult } from '../src/movement/result';
import { discriminatorQuestions } from '../src/narrowing/bank';
import { answered } from '../src/questions/answer';
import type { BodySelection } from '../src/regions/types';
import { useSession } from '../src/store/session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const selection: BodySelection = { regionId: 'shoulder_right', subRegionId: 'top', point: { x: -0.17, y: 1.4, z: -0.03 }, hitStructure: null, layer: 'muscle' };
const q = (id: string) => discriminatorQuestions().find((x) => x.questionId === id)!;
const dataDir = join(__dirname, '..', '..', 'server', 'data');
const conditionNames: string[] = readdirSync(dataDir)
  .filter((f) => /^conditions_.*\.json$/.test(f))
  .flatMap((f) => (JSON.parse(readFileSync(join(dataDir, f), 'utf8')) as { conditions: { name: string }[] }).conditions.map((c) => c.name));

const textOf = (root: ReactTestInstance): string => {
  const out: string[] = [];
  const walk = (n: ReactTestInstance | string) => {
    if (typeof n === 'string') out.push(n);
    else n.children.forEach((c) => walk(c as ReactTestInstance | string));
  };
  walk(root);
  return out.join(' | ');
};
const byTestId = (root: ReactTestInstance, id: string) => root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const rendered: ReturnType<typeof create>[] = [];
const render = (el: React.ReactElement) => {
  let tree!: ReturnType<typeof create>;
  act(() => { tree = create(el); rendered.push(tree); });
  return tree;
};
afterEach(() => act(() => { for (const tree of rendered.splice(0)) tree.unmount(); }));

beforeEach(() => {
  setLanguage('en');
  useSession.getState().reset();
  useSession.getState().setSelection(selection);
  useSession.getState().setMode('region');
  useSession.setState({ gateVerdict: 'SAFE' });
});

const run = () => {
  for (const [id, v] of [['Q_ST_BONE_POINT', false], ['Q_ST_TINGLE', false], ['Q_ST_NECK', false], ['Q_ST_NUMB', false]] as const) submitQuestion({ questionId: id, type: 'yesno', value: v, state: 'answered' });
  submitMovement(buildMovementResult('sideways_raise', { kind: 'felt', pain: true, weak: false, couldNot: false }), 'pain');
  submitQuestion(answered(q('Q_DQ_OVERHEAD'), true));
  submitMovement(buildMovementResult('forward_raise', { kind: 'skip' }), 'skip');
};

describe('level meter: three segments, no number', () => {
  it.each([['low', 1, 'Low'], ['moderate', 2, 'Medium'], ['higher', 3, 'High']] as const)('%s fills %i of three segments and is read as the level word only', (band, filled, word) => {
    const tree = render(createElement(StructureCard, { name: 'Deltoid', level: band, lines: [] }));
    expect(byTestId(tree.root, 'level-seg-filled')).toHaveLength(filled);
    expect(byTestId(tree.root, 'level-seg-empty')).toHaveLength(3 - filled);
    const meter = byTestId(tree.root, 'level-meter')[0];
    expect(meter.props.accessibilityLabel).toBe(word);
    const all = textOf(tree.root);
    expect(all).toContain(word);
    expect(all).not.toMatch(/\d|%/);
  });

  it('a structure type without a level shows no meter', () => {
    const tree = render(createElement(StructureCard, { name: 'Nerve or neck', lines: ['Based on the area you marked.'] }));
    expect(byTestId(tree.root, 'level-meter')).toHaveLength(0);
  });

  it('the meter itself renders no text', () => {
    const tree = render(createElement(LevelMeter, { level: 'higher', label: 'High' }));
    expect(textOf(tree.root)).toBe('');
  });
});

describe('the final report cards', () => {
  it('shows the four cards, one structure card per candidate with its meter, and no percent, digit or condition name', () => {
    run();
    const live = useSession.getState().liveState!;
    expect(live.candidates.length).toBeGreaterThan(0);
    const tree = render(createElement(Result));
    const all = textOf(tree.root);
    expect(byTestId(tree.root, 'status-card')).toHaveLength(1);
    expect(byTestId(tree.root, 'structures-card')).toHaveLength(1);
    expect(byTestId(tree.root, 'summary-accordion')).toHaveLength(1);
    expect(byTestId(tree.root, 'structure-card')).toHaveLength(live.candidates.length);
    const meters = byTestId(tree.root, 'level-meter');
    expect(meters).toHaveLength(live.candidates.length);
    const want: Record<string, number> = { low: 1, moderate: 2, higher: 3 };
    const filled = meters.map((m) => m.findAll((n) => typeof n.type === 'string' && n.props.testID === 'level-seg-filled').length).sort();
    expect(filled).toEqual(live.candidates.map((c) => want[c.band]).sort());
    expect(all).toContain('Structures that may be involved');
    expect(all).toContain('Move only as far as comfortable. Stop if pain is sharp or severe.');
    expect(all).not.toMatch(/%|٪/);
    expect(all.slice(all.indexOf('Structures that may be involved'))).not.toMatch(/\d/);
    expect(all).not.toMatch(/injur|torn|diagnosed|probab|confidence/i);
    expect(all).not.toMatch(/Moderate|Higher/);
    for (const name of conditionNames) expect(all).not.toContain(name);
  });

  it('the summary is collapsed by default and opens to the tapped region and the answered questions', async () => {
    run();
    const tree = render(createElement(Result));
    expect(textOf(tree.root)).not.toContain('Tapped region');
    const toggle = tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.testID === 'summary-toggle')[0];
    expect(toggle.props.accessibilityState).toEqual({ expanded: false });
    await act(async () => { toggle.props.onPress(); });
    const all = textOf(tree.root);
    expect(all).toContain('Tapped region');
    expect(all).toContain('Answered questions');
    expect(all).not.toMatch(/%/);
  });

  it('a routine result has no urgent wording in its next step', () => {
    run();
    useSession.setState({ gateOutput: { verdict: 'SAFE', level: 'ROUTINE', firedRules: [] } as never });
    const tree = render(createElement(Result));
    const hero = byTestId(tree.root, 'status-card')[0];
    expect(textOf(hero)).not.toMatch(/urgent|emergency|1122/i);
    expect(textOf(hero)).toContain('Routine');
  });
});
