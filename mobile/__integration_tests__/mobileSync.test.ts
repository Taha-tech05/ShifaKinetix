import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../__storage_tests__/sqlite';
import { SafetySession } from '../src/gate/safetySession';
import { CONTENT_VERSION, questions, SafetyAnswer } from '../src/gate/evaluate';
import { useSession } from '../src/store/session';
import { ApiClient } from '../src/storage/apiClient';
import * as SafetyCoordinator from '../src/gate/safetySession';
import { submitMovementDurable, goBackDurable } from '../src/flow/live';
import { loadCases } from '../src/server/cases';
import { checkInQuestions, sendCheckIn } from '../src/care/checkInApi';
import ankleCases from '../../shared/gate_test_cases_ankle.json';
import kneeCases from '../../shared/gate_test_cases_knee.json';
import { LOW_RISK } from '../__tests__/support/safetyAnswers';

// Run through scripts/check_mobile_sync.py: no mocked HTTP, gate, store or database.
const url = process.env.SHIFA_TEST_API_URL!;
let directory: string;
let opened: ReturnType<typeof openDatabase>;
let session: SafetySession;
let patient: ApiClient;
let doctor: ApiClient;
let otherPatient: ApiClient;
let sequence = 0;
let intakeId: string;
async function login(id: string, role: 'patient' | 'doctor') {
  const response = await fetch(`${url}/auth/dev-login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: id, role }) });
  if (!response.ok) throw new Error('Disposable demo sign-in failed.');
  return new ApiClient(url, (await response.json()).token, fetch, true);
}
const negative = (id: string): SafetyAnswer => {
  const q = questions.find((q) => q.questionId === id)!;
  return { questionId: id, type: q.type as SafetyAnswer['type'], value: LOW_RISK[id] ?? false, state: 'answered' };
};
const MOVES = ['sideways_raise', 'forward_raise', 'can_position_hold', 'outward_push_elbow_at_side', 'belly_press', 'hand_behind_back'];
const fullSet = (...failed: string[]) => MOVES.forEach((movementId) => useSession.getState().recordMovement({
  movementId, painful: failed.includes(movementId), weak: false, unableToDo: failed.includes(movementId), measuredAngle: null, state: 'answered' }));
async function upload() { return opened.store.syncOrdered(intakeId, 'fictional-patient', (e) => patient.send(e)); }
beforeAll(async () => {
  if (!url) throw Error('Run scripts/check_mobile_sync.py to start the isolated server.');
  patient = await login('fictional-patient', 'patient');
  doctor = await login('fictional-doctor', 'doctor');
  otherPatient = await login('fictional-other', 'patient');
});
beforeEach(async () => {
  useSession.getState().reset();
  directory = mkdtempSync(join(tmpdir(), 'shifa-http-'));
  opened = openDatabase(join(directory, 'mobile.db')); await opened.store.initialize();
  useSession.getState().setMode('region');
  useSession.getState().setSelection({ regionId: 'shoulder_right', subRegionId: 'front',
    point: { x: 0, y: 1, z: 0 }, layer: 'muscle', hitStructure: null });
  useSession.getState().recordAnswer({ questionId: 'Q_BASICS_HOW', type: 'chooseone', value: 'after_injury', state: 'answered' });
  session = new SafetySession(opened.store); intakeId = `http-intake-${++sequence}`;
  await session.start(intakeId);
  for (const q of questions.filter((q) => q.required)) await session.save(negative(q.questionId));
  expect((await session.checkpoint()).verdict).toBe('SAFE');
}, 30000);
afterEach(() => { jest.restoreAllMocks(); session.dispose(); opened.db.close(); rmSync(directory, { recursive: true, force: true }); });

test('offline injury clarification survives restart/upload and roles protect reports', async () => {
  session.dispose(); useSession.getState().reset(); opened.db.close();
  opened = openDatabase(join(directory, 'mobile.db')); await opened.store.initialize();
  session = new SafetySession(opened.store);
  expect((await session.resumeLatest()).verdict).toBe('SAFE');
  expect((await upload()).remaining).toBe(0);
  expect(await patient.gate(intakeId)).toEqual(useSession.getState().gateOutput);
  expect((await doctor.doctorReport(intakeId)).intakeId).toBe(intakeId);
  await expect(patient.doctorReport(intakeId)).rejects.toThrow('Doctor access');
  await expect(otherPatient.gate(intakeId)).rejects.toThrow('not allowed');
}, 30000);

test('weakness never re-asks; an old negative never clears a failed movement, one fresh check restores identical SAFE', async () => {
  useSession.getState().recordMovement({ movementId: 'sideways_raise', painful: false, weak: true,
    unableToDo: false, measuredAngle: 80, state: 'answered' });
  expect((await session.checkpoint()).verdict).toBe('SAFE');
  fullSet('sideways_raise');
  expect((await session.checkpoint()).firedRules.map((r) => r.ruleId)).toEqual(['F_unable']);
  await upload();
  expect(await patient.gate(intakeId)).toEqual(useSession.getState().gateOutput);
  await session.save(negative('unable'));
  expect((await session.checkpoint()).verdict).toBe('SAFE');
  await upload();
  expect(await patient.gate(intakeId)).toEqual(useSession.getState().gateOutput);
  // Evidence changes after an earlier review require a new review on both sides.
  fullSet('sideways_raise', 'belly_press');
  expect((await session.checkpoint()).verdict).toBe('CLARIFY');
  await upload();
  expect(await patient.gate(intakeId)).toEqual(useSession.getState().gateOutput);
}, 30000);

test('lost HTTP acknowledgement retries safely; repeated uncertainty and confirmed danger block differential', async () => {
  const first = (await opened.store.pending(intakeId))[0];
  await expect(opened.store.syncOrdered(intakeId, 'fictional-patient', async (event) => {
    await patient.send(event); throw Error('connection lost after server commit');
  })).rejects.toThrow('connection lost');
  expect((await opened.store.pending(intakeId))[0].id).toBe(first.id);
  await upload(); expect((await patient.gate(intakeId)).verdict).toBe('SAFE');
  await session.save({ ...negative('unable'), value: null, state: 'unknown', clarificationAttempted: true });
  await upload();
  expect(await patient.gate(intakeId)).toEqual(useSession.getState().gateOutput);
  expect((await doctor.doctorReport(intakeId)).differential).toEqual([]);
  await session.save({ ...negative('numb'), value: true }); await upload();
  expect((await patient.gate(intakeId)).verdict).toBe('RED_FLAG');
  expect((await doctor.doctorReport(intakeId)).differential).toEqual([]);
}, 30000);

test('live movement/back history and narrowing snapshots survive restart and reach doctor-only audit', async () => {
  jest.spyOn(SafetyCoordinator, 'openSafetySession').mockResolvedValue(session);
  expect((await submitMovementDurable({ movementId: 'sideways_raise', painful: false, weak: false,
    unableToDo: false, measuredAngle: 90, state: 'answered' }, 'no pain')).verdict).toBe('SAFE');
  await session.checkpoint();
  expect((await goBackDurable()).ok).toBe(true);
  await session.checkpoint();
  const before = useSession.getState();
  expect(before.history[0].supersededAt).toBeDefined();
  expect(before.narrowingTrail).toHaveLength(2);
  session.dispose(); useSession.getState().reset(); opened.db.close();
  opened = openDatabase(join(directory, 'mobile.db')); await opened.store.initialize();
  session = new SafetySession(opened.store); await session.resumeLatest();
  expect(useSession.getState().history).toEqual(before.history);
  expect(useSession.getState().narrowingTrail).toEqual(before.narrowingTrail);
  await upload();
  const signIn = await fetch(`${url}/auth/dev-login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: 'fictional-doctor', role: 'doctor' }) });
  const response = await fetch(`${url}/intakes/${intakeId}/audit`, {
    headers: { Authorization: `Bearer ${(await signIn.json()).token}` },
  });
  expect(response.status).toBe(200);
  const audit = await response.json();
  const latest = audit.contextHistory.at(-1).context;
  expect(latest.history).toEqual(before.history);
  expect(latest.narrowingTrail).toEqual(before.narrowingTrail);
  expect(latest.clientGate).toEqual(before.gateOutput);
  expect(audit.answerHistory).toHaveLength(questions.filter((q) => q.required).length);
  expect(audit.gateRuns.length).toBeGreaterThan(0);
}, 30000);

test('the server screens\' API calls work against the real server: sign-in, patient report without differential, doctor audit', async () => {
  await ApiClient.health(url, fetch, true);
  const login = await ApiClient.devLogin(url, 'fictional-patient', 'patient', fetch, true);
  expect(login.identity).toEqual({ id: 'fictional-patient', role: 'patient' });
  // asking for the other role does not change the account's role: the server refuses
  await expect(ApiClient.devLogin(url, 'fictional-patient', 'doctor', fetch, true)).rejects.toThrow('different role');
  await upload();
  const ready = await patient.patientReport(intakeId);
  expect(ready.status).toBe('READY');
  expect(JSON.stringify(ready)).not.toMatch(/differential|condition|score|firedRules/);
  await session.save({ ...negative('numb'), value: true }); await upload();
  const refer = await patient.patientReport(intakeId);
  expect(refer.status).toBe('REFER');
  expect(refer.musclesThatMayBeInvolved).toBeUndefined();
  await expect(otherPatient.patientReport(intakeId)).rejects.toThrow('not allowed');
  const audit = await doctor.audit(intakeId);
  expect(audit.intakeId).toBe(intakeId);
  expect(audit.gateRuns.length).toBeGreaterThan(0);
  await expect(patient.audit(intakeId)).rejects.toThrow('Doctor access');
  const direct = await fetch(`${url}/intakes/${intakeId}/audit`, { headers: { Authorization: `Bearer ${login.token}` } });
  expect(direct.status).toBe(403);
}, 30000);

test('the doctors latest cases come from the seeded demo cases, judged by the real server gate, urgent first', async () => {
  const { rows, total } = await loadCases(doctor);
  expect(total).toBe(rows.length);
  // the list also holds what the other tests uploaded; the order by urgency holds for all of it
  expect(rows.filter((r) => r.id.startsWith('demo-case-')).map((r) => [r.id, r.verdict])).toEqual([
    ['demo-case-danger', 'RED_FLAG'], ['demo-case-unsure', 'CLARIFY'], ['demo-case-safe', 'SAFE'],
  ]);
  const report = await doctor.doctorReport('demo-case-danger');
  expect(report.gate.verdict).toBe('RED_FLAG');
  expect(report.differential).toEqual([]);
  const safeReport = await doctor.patientReport('demo-case-safe').catch((e: Error) => e.message);
  expect(safeReport).toMatchObject({ status: 'READY' });
  expect(JSON.stringify(safeReport)).not.toMatch(/differential|condition|score|firedRules/);
}, 30000);

// TA-13: changing an earlier answer adds a new event. The server keeps the first value and the changed one.
test('a changed safety answer: the server history keeps the first and the changed value, and judges the changed one', async () => {
  const id = `http-change-${++sequence}`;
  await opened.store.createIntake(id, 'shoulder');
  await opened.store.saveAnswer(id, negative('numb'));
  await opened.store.syncOrdered(id, 'fictional-patient', (e) => patient.send(e));
  await opened.store.saveAnswer(id, { ...negative('numb'), value: true }); // the patient taps Change
  await opened.store.syncOrdered(id, 'fictional-patient', (e) => patient.send(e));
  const history = (await doctor.audit(id)).answerHistory.filter((a) => a.questionId === 'numb');
  expect(history.map((a) => a.answer.value)).toEqual([false, true]);
  expect(await patient.gate(id)).toEqual(await opened.store.savedGate(id));
}, 30000);

// Follow-up check-in: the phone's client against the real server.
test('a check-in: calm, then a danger answer escalates; a non-shoulder region is served too (T17)', async () => {
  const id = `http-checkin-${++sequence}`;
  await opened.store.createIntake(id, 'shoulder');
  await opened.store.saveAnswer(id, negative('numb'));
  await opened.store.syncOrdered(id, 'fictional-patient', (e) => patient.send(e));
  const asked = checkInQuestions('shoulder');
  const calm = asked.map((q) => negative(q.questionId));
  const first = await sendCheckIn(patient, id, 'one', 'same', calm);
  expect(first.status).toBe('stored');
  expect(first.askAgain).toEqual([]);
  expect(first.gate.verdict).not.toBe('RED_FLAG');
  expect((await sendCheckIn(patient, id, 'one', 'same', calm)).status).toBe('duplicate');
  const danger = await sendCheckIn(patient, id, 'two', 'worse', [{ ...calm[0], value: true }]);
  expect(danger.gate.verdict).toBe('RED_FLAG');
  expect(danger.escalated).toBe(true);
  // every region has phrase checking and check-in since T17: the ankle is served, not refused
  const offId = `http-checkin-ankle-${++sequence}`;
  await opened.store.createIntake(offId, 'ankle');
  const off = (ankleCases.cases as { answers: SafetyAnswer[]; expectedOutput: { verdict: string } }[]).find((c) => c.expectedOutput.verdict === 'SAFE')!;
  for (const a of off.answers) await opened.store.saveAnswer(offId, a);
  await opened.store.syncOrdered(offId, 'fictional-patient', (e) => patient.send(e));
  await expect(sendCheckIn(patient, offId, 'k', 'same', [])).resolves.toMatchObject({ status: 'stored' });
}, 30000);

// T6: a knee intake is uploaded with its region and judged by the SERVER under the knee bank; the answers are the same ones the phone judged.
test('a knee intake uploads with its region, the server agrees with the phone, and a wrong region is refused in plain words', async () => {
  const safe = (kneeCases.cases as { answers: SafetyAnswer[]; expectedOutput: { verdict: string } }[]).find((c) => c.expectedOutput.verdict === 'SAFE')!;
  const kneeId = `http-knee-${++sequence}`;
  await opened.store.createIntake(kneeId, 'knee');
  for (const a of safe.answers) await opened.store.saveAnswer(kneeId, a);
  const sent = await opened.store.syncOrdered(kneeId, 'fictional-patient', (e) => patient.send(e));
  expect(sent.remaining).toBe(0);
  expect(await patient.gate(kneeId)).toEqual(await opened.store.savedGate(kneeId));
  expect((await patient.gate(kneeId)).verdict).toBe('SAFE');
  // the first event fixed the region: an event with no region (the shoulder) or a made-up one is refused and nothing changes
  const event = { kind: 'answer' as const, intakeId: kneeId, idempotencyKey: `${kneeId}:x`, contentVersion: CONTENT_VERSION,
    answer: safe.answers[0] };
  await expect(patient.send(event)).rejects.toMatchObject({ code: 'REGION_MISMATCH' });
  await expect(patient.send({ ...event, region: 'hand', contentVersion: 'hand-1' })).rejects.toMatchObject({ code: 'REGION_UNSUPPORTED' });
  expect(await patient.gate(kneeId)).toEqual(await opened.store.savedGate(kneeId));
}, 30000);
