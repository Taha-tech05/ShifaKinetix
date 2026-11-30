import { act, create } from 'react-test-renderer';
import { SafetyQuestionnaire } from '../src/gate/SafetyQuestionnaire';
import { SafetyStopNotice } from '../src/gate/SafetyStopNotice';
import { openSafetySession, SafetySession } from '../src/gate/safetySession';
import { bankFor, GateOutput } from '../src/gate/evaluate';
import { useSession } from '../src/store/session';
import { useScene } from '../src/ui/scene';

// A region other than the shoulder: question ids repeat between banks, so the wording and the counts must come from the
// chosen region's own bank. Draft, awaiting clinician review.
jest.mock('expo-crypto', () => ({ randomUUID: () => 'fictional-intake' }));
jest.mock('../src/gate/safetySession', () => ({ ...jest.requireActual('../src/gate/safetySession'), openSafetySession: jest.fn() }));
jest.mock('../src/components/Screen', () => ({ Screen: ({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) => <>{children}{footer}</> }));
jest.mock('react-native', () => ({ ...jest.requireActual('./support/react-native'), TextInput: 'TextInput' }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const wording = (region: string, id: string) => bankFor(region)!.questions.find((q) => q.questionId === id)!.wording;
let tree: ReturnType<typeof create> | undefined;

beforeEach(() => {
  useSession.getState().reset();
  useSession.getState().setMode('region');
  useSession.getState().setSelection({ regionId: 'knee_right', subRegionId: 'front',
    point: { x: 0, y: 1, z: 0 }, layer: 'muscle', hitStructure: null });
});
afterEach(() => { act(() => tree?.unmount()); tree = undefined; });

test('the stop notice offers to review a knee answer in the knee bank wording, not the shoulder wording', async () => {
  const shared = ['shape', 'inflammation'];
  for (const id of shared) expect(wording('knee', id)).not.toBe(wording('shoulder', id)); // otherwise this proves nothing
  useSession.setState({ gateOutput: { verdict: 'RED_FLAG', firedRules: [{ ruleId: 'fictional', matchedAnswers: shared, source: 'test', reason: 'test' }] } as unknown as GateOutput });
  jest.mocked(openSafetySession).mockResolvedValue({ checkpoint: async () => useSession.getState().gateOutput! } as unknown as SafetySession);
  await act(async () => { tree = create(<SafetyStopNotice />); });
  const labels = tree!.root.findAll((n) => (n.type as unknown) === 'Pressable').map((n) => n.props.accessibilityLabel);
  for (const id of shared) {
    expect(labels).toContain(`Review: ${wording('knee', id)}`);
    expect(labels).not.toContain(`Review: ${wording('shoulder', id)}`);
  }
});

test('before a knee question is loaded, the progress count comes from the knee bank', async () => {
  const required = (region: string) => bankFor(region)!.questions.filter((q) => q.required).length;
  expect(required('knee')).not.toBe(required('shoulder'));
  jest.mocked(openSafetySession).mockReturnValue(new Promise<SafetySession>(() => {})); // still loading
  await act(async () => { tree = create(<SafetyQuestionnaire />); });
  expect(useScene.getState().progress?.label).toContain(String(required('knee')));
  expect(useScene.getState().progress?.label).not.toContain(String(required('shoulder')));
});
