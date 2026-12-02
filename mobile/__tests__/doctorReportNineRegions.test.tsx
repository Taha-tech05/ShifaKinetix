import './support/mockBody3d';
// The doctor report for the nine regions whose patients do no movements. The reports in the fixture came from a temporary real
// server (one "yes" to one fixed muscle question each); quoted reference text was removed. Fictional data only.
import { act, create } from 'react-test-renderer';
import { setLanguage } from '../src/i18n';
import { movementsFor } from '../src/movement/regionMovements';
import { REGION_KEYS } from '../src/regions/registry';
import { DoctorReportScreen } from '../src/reports/DoctorReportScreen';
import type { DoctorReport } from '../src/reports/doctorReport';
import { validDoctorReport } from '../src/reports/validation';
import reports from './fixtures/serverNineMuscles.json';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NINE = Object.entries(reports as unknown as Record<string, DoctorReport>);
let tree: ReturnType<typeof create>;
const out = () => JSON.stringify(tree.toJSON());
async function show(report: DoctorReport) {
  await act(async () => { tree = create(<DoctorReportScreen access={{ role: 'doctor', load: async () => report }} />); });
}
const shown = (id: string) => `"${id.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())}"`;

beforeEach(() => setLanguage('en'));
afterEach(() => { if (tree) act(() => tree.unmount()); });

test('the fixture covers exactly the regions with no guided movements on this phone', () => {
  expect(NINE.map(([r]) => r).sort()).toEqual(REGION_KEYS.filter((r) => movementsFor(r).length === 0).sort());
});

test.each(NINE)('%s: accepted, muscles in the server order, and nothing says movements were done', async (_region, report) => {
  expect(validDoctorReport(report)).toBe(true);
  await show(report);
  const screen = out();
  const muscles = report.narrowing!.candidates.map((c) => c.muscleId);
  expect(muscles.length).toBeGreaterThan(0);
  const places = muscles.map((m) => screen.indexOf(shown(m)));
  expect(places.every((p) => p >= 0)).toBe(true);
  expect(places).toEqual([...places].sort((a, b) => a - b));
  expect(screen).toContain('From the answers to the fixed muscle questions. No movements were done.');
  if (report.narrowing!.cluster) expect(screen).toContain('could not be told apart by the questions asked.');
  expect(screen).not.toContain('From the movements tried');
  expect(screen).not.toContain('by the movements tested');
});

test('with no muscle to show, the reason given is the questions, not movements', async () => {
  await show({ ...NINE[0][1], narrowing: { candidates: [], cluster: false } });
  expect(out()).toContain('No answers to the muscle questions pointed to a muscle.');
  expect(out()).not.toContain('No movement results');
});

test('a region with guided movements keeps the movement wording', async () => {
  await show({ ...NINE[0][1], region: 'knee', narrowing: { candidates: [{ muscleId: 'quadriceps', confidence: 0.5, reason: 'r' }], cluster: true } });
  expect(out()).toContain('From the movements tried.');
  expect(out()).toContain('by the movements tested.');
});
