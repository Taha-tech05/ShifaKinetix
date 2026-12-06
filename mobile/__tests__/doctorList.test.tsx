// The doctor list (R8): the same demo doctors for everyone, "any available doctor" by default, nothing said to be sent without
// an acknowledgement, and emergency help never waits for it. Fictional data only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as expoRouter from 'expo-router';
import { act, create } from 'react-test-renderer';
import { ConnectDoctor } from '../src/care/ConnectDoctor';
import type { DemoDoctor, DoctorDirectory } from '../src/handoff/contract';
import { doctorDirectory } from '../src/handoff/doctors/adapter';
import { DoctorList } from '../src/handoff/doctors/DoctorList';
import { DoctorPanel } from '../src/handoff/DoctorPanel';
import { setLanguage, t } from '../src/i18n';
import { useSession } from '../src/store/session';

jest.mock('../src/care/useOpenUploadedIntake', () => ({ useOpenUploadedIntake: () => 'intake-1' }));
jest.mock('../src/care/MyCareThread', () => ({ MyCareThread: () => require('react').createElement('MyCareThread') }));
jest.mock('../src/care/phoneAssessment', () => ({ openAssessmentId: async () => null, savedIntakeRegion: async () => undefined }));
jest.mock('../src/server/roleAccess', () => ({ useRoleApi: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let tree: ReturnType<typeof create>;
const dump = () => JSON.stringify(tree.toJSON());
const pressables = (label: string) => tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label);
const press = async (label: string) => { await act(async () => { pressables(label)[0].props.onPress(); }); };
const render = async (element: React.ReactElement) => { await act(async () => { tree = create(element); }); };
const has = (type: string) => tree.root.findAll((n) => (n.type as unknown) === type).length > 0;
const name = (letter: string) => t('doctorList.name', { letter });
const doctors: DemoDoctor[] = [{ id: 'z', letter: 'Z', demo: true }, { id: 'a', letter: 'A', demo: true }];
const directory = (over: Partial<DoctorDirectory> = {}): DoctorDirectory => ({ list: async () => doctors,
  assign: jest.fn(async () => ({ status: 'acknowledged' as const })), ...over });
const names = () => tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && /Demo Doctor|Any available/.test(String(n.props.accessibilityLabel)))
  .map((n) => String(n.props.accessibilityLabel));

beforeEach(() => { setLanguage('en'); useSession.getState().reset(); });
afterEach(() => act(() => tree.unmount()));

test('the built-in list is fake doctors only, "any available doctor" first and preselected', async () => {
  const sent = jest.spyOn(doctorDirectory, 'assign');
  await render(<DoctorList intakeId="intake-1" />);
  expect(names()).toEqual([t('doctorList.any'), name('A'), name('B'), name('C')]);
  expect(dump().split(t('doctorList.demo'))).toHaveLength(4); // each of the three is marked
  await press(t('doctorList.confirm'));
  expect(sent).toHaveBeenCalledWith('intake-1', null);
  expect(dump()).toContain(t('doctorList.notSent'));
  expect(dump()).not.toContain('was sent');
  sent.mockRestore();
});

// English approved by Zaid for after SD-4 (2026-12-01), docs/review/zd-r8-doctor-list.md
test('before anything is chosen, the patient is told who can see the case after a choice', async () => {
  await render(<DoctorList intakeId="intake-1" />);
  const access = 'After you choose a doctor, a case without a danger sign can be seen only by that doctor. If it has a danger sign and is not acknowledged or replied to in time, or your doctor becomes unavailable, other doctors can see it. Until a doctor is assigned, doctors can see your assessment. People who manage the demo server may also be able to see your answers. A reply is not guaranteed. In an emergency, do not wait: call Rescue 1122.';
  expect(t('doctorList.access')).toBe(access);
  expect(dump()).toContain(access);
  expect(dump().indexOf(access)).toBeLessThan(dump().indexOf(t('doctorList.confirm')));
});

test('the sent and failed words promise no reply and say what to do', () => {
  expect(t('doctorList.sent', { name: 'X' })).toBe('Your choice was sent: X. A reply may be late or may not come. Do not wait if you need help now. In an emergency call Rescue 1122.');
  expect(t('doctorList.failed')).toBe('The list of doctors could not be loaded. If you are worried, see a doctor. In an emergency call Rescue 1122.');
});

test('the list is shown in the order given, whatever the assessment is about: nothing is matched, sorted or filtered', async () => {
  const seen: string[][] = [];
  for (const regionId of ['shoulder_right', 'abdomen']) {
    useSession.getState().reset();
    useSession.setState({ selection: { regionId, subRegionId: 'front', point: { x: 0, y: 0, z: 0 }, layer: 'muscle', hitStructure: null } });
    await render(<DoctorList intakeId="intake-1" directory={directory()} />);
    seen.push(names());
    act(() => tree.unmount());
  }
  expect(seen[0]).toEqual([t('doctorList.any'), name('Z'), name('A')]);
  expect(seen[1]).toEqual(seen[0]);
  await render(<DoctorList intakeId="intake-1" directory={directory()} />);
  // and the screen's code reads nothing about the patient
  expect(readFileSync(join(__dirname, '../src/handoff/doctors/DoctorList.tsx'), 'utf8')).not.toMatch(/store\/session|narrowing|\.sort\(|\.filter\(/);
});

test('choosing one doctor sends that id, and only the acknowledgement says sent and calls back', async () => {
  const d = directory();
  const done = jest.fn();
  await render(<DoctorList intakeId="intake-1" directory={d} onAcknowledged={done} />);
  await press(name('A'));
  expect(d.assign).not.toHaveBeenCalled(); // choosing is not sending
  await press(t('doctorList.confirm'));
  expect(d.assign).toHaveBeenCalledWith('intake-1', 'a');
  expect(done).toHaveBeenCalledTimes(1);
  expect(dump()).toContain(t('doctorList.sent', { name: name('A') }));
});

test.each([
  ['it fails', async () => { throw new Error('network'); }],
  ['it says not sent', async () => ({ status: 'not_sent' as const })],
])('when %s, nothing is reported as sent and the choice can be confirmed again', async (_n, assign) => {
  const done = jest.fn();
  await render(<DoctorList intakeId="intake-1" directory={directory({ assign })} onAcknowledged={done} />);
  await press(t('doctorList.confirm'));
  expect(dump()).toContain(t('doctorList.notSent'));
  expect(done).not.toHaveBeenCalled();
  expect(pressables(t('doctorList.confirm'))).toHaveLength(1);
});

test('an unavailable doctor is marked, cannot be chosen, and the availability note promises nothing', async () => {
  const d = directory({ list: async () => [{ id: 'a', letter: 'A', demo: true, available: true }, { id: 'b', letter: 'B', demo: true, available: false }] });
  await render(<DoctorList intakeId="intake-1" directory={d} />);
  expect(t('doctorList.availability')).toBe('"Available" means you can choose this doctor. It does not mean the doctor is online now or will reply. If you need urgent help, do not wait for a doctor here. See a doctor in person or call Rescue 1122.');
  expect(dump()).toContain('Available\\" means you can choose');
  const b = tree.root.findAll((n) => typeof n.type === 'string' && String(n.props.accessibilityLabel).startsWith(name('B')));
  expect(b.length).toBeGreaterThan(0);
  expect(b.some((n) => (n.type as unknown) === 'Pressable' || n.props.onPress)).toBe(false); // not choosable
  expect(String(b[0].props.accessibilityLabel)).toContain(t('doctorList.unavailable'));
  await press(name('A'));
  await press(t('doctorList.confirm'));
  expect(d.assign).toHaveBeenCalledWith('intake-1', 'a');
});

test('with no confirmed assessment nothing is sent', async () => {
  const d = directory();
  await render(<DoctorList intakeId={null} directory={d} />);
  const confirm = pressables(t('doctorList.confirm'))[0];
  expect(confirm.props.accessibilityState.disabled).toBe(true);
  expect(d.assign).not.toHaveBeenCalled();
  expect(dump()).toContain(t('doctorList.noAssessment'));
  expect(dump()).not.toContain(t('doctorList.notSent'));
});

test.each([
  ['it cannot be loaded', async () => { throw new Error('network'); }],
  ['it holds someone not marked as a demo doctor', async () => [{ id: 'x', letter: 'Real Name', demo: false } as unknown as DemoDoctor]],
])('when %s, no doctor is named and "any available doctor" stays', async (_n, list) => {
  await render(<DoctorList intakeId="intake-1" directory={directory({ list })} />);
  expect(names()).toEqual([t('doctorList.any')]);
  expect(dump()).toContain(t('doctorList.failed'));
  expect(dump()).not.toContain('Real Name');
});

test('in the thread, a doctor conversation is offered only after the acknowledgement, and it opens on its own My Care page', async () => {
  const push = jest.spyOn(expoRouter.router, 'push').mockImplementation(() => undefined);
  await render(<DoctorPanel />);
  await press(t('doctorList.confirm'));
  expect(pressables(t('care.openConversation'))).toHaveLength(0);
  act(() => tree.unmount());
  await render(<DoctorPanel directory={directory()} />);
  await press(t('doctorList.confirm'));
  expect(pressables(t('care.openConversation'))).toHaveLength(1); // acknowledged: now offered
  await press(t('care.openConversation'));
  // not drawn inside the AI assistant's sheet: the patient goes to the conversation page of My Care
  expect(has('MyCareThread')).toBe(false);
  expect(push).toHaveBeenCalledWith({ pathname: '/(tabs)/my-care', params: { intake: 'intake-1' } });
  push.mockRestore();
});

test('after a danger sign the call and the send button are there while the list never loads, and they come first', async () => {
  const slow = jest.spyOn(doctorDirectory, 'list').mockImplementation(() => new Promise(() => undefined));
  const api = {} as never;
  await render(<ConnectDoctor api={api} intakeId="intake-1" urgent />);
  expect(dump()).toContain('1122');
  expect(pressables(t('connectDoctor.send'))[0].props.disabled).toBeFalsy();
  expect(dump()).toContain(t('doctorList.urgentNote'));
  expect(dump().indexOf('1122')).toBeLessThan(dump().indexOf(t('doctorList.title')));
  expect(dump().indexOf(t('connectDoctor.send'))).toBeLessThan(dump().indexOf(t('doctorList.title')));
  slow.mockRestore();
});

test('the urgent screen itself does not know the list', () => {
  for (const f of ['app/report/urgent.tsx', 'components/SosButton.tsx']) {
    expect(readFileSync(join(__dirname, '../src', f), 'utf8')).not.toMatch(/handoff|DoctorList/);
  }
});

test('an unsent check-in offers no list', async () => {
  await render(<ConnectDoctor api={null} intakeId="intake-1" urgent named unsentCheckIn />);
  expect(dump()).not.toContain(t('doctorList.title'));
});

test('in the thread the emergency call is there while the list never loads and while confirming hangs', async () => {
  const never = () => new Promise<never>(() => undefined);
  await render(<DoctorPanel directory={directory({ list: never })} />);
  expect(dump()).toContain('1122');
  act(() => tree.unmount());
  await render(<DoctorPanel directory={directory({ assign: never })} />);
  await press(t('doctorList.confirm'));
  expect(dump()).toContain('1122');
});
