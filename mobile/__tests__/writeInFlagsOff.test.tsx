// Flags ON in every build (T17): a typed text is only a proposal, and no answer is recorded until the patient taps.
import { act, create } from 'react-test-renderer';
import Basics from '../src/app/report/basics';
import { FREE_TEXT_COMPOSER, FREE_TEXT_ON_RED_FLAG, forceChatUiForTests } from '../src/chat/config';
import { useWriteIn } from '../src/chat/live/writeInFlow';
import { useServer } from '../src/server/connection';
import { ApiClient } from '../src/storage/apiClient';
import { useSession } from '../src/store/session';
import { SceneHostContext, useScene } from '../src/ui/scene';
import { json, MATCH_RESPONSE } from './fixtures/careExamples';
import { createElement } from 'react';

jest.mock('../src/gate/safetySession', () => ({
  ...jest.requireActual('../src/gate/safetySession'),
  openSafetySession: async () => ({
    activeId: 'intake-1',
    checkpoint: async () => { const s = jest.requireActual('../src/store/session').useSession.getState(); return s.gateOutput ?? { verdict: s.gateVerdict, firedRules: [] }; },
  }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it('the test environment has both free-text flags on (T17)', () => {
  expect(FREE_TEXT_COMPOSER).toBe(true);
  expect(FREE_TEXT_ON_RED_FLAG).toBe(true);
});

it('basics: a typed text is only a proposal; the matcher is asked and no answer is recorded until a tap', async () => {
  const fetchSpy = jest.fn(async () => json({ ...MATCH_RESPONSE, option_id: 'today' }));
  useServer.setState({ status: 'connected', identity: { id: 'p1', role: 'patient' } as never, recentIntakeIds: ['intake-1'],
    api: new ApiClient('https://demo.example', 'tok', fetchSpy as unknown as typeof fetch, false, 200) });
  forceChatUiForTests(true);
  useWriteIn.getState().reset();
  useSession.getState().reset();
  useSession.getState().setSelection({ regionId: 'shoulder_right', subRegionId: 'top', point: { x: -0.17, y: 1.4, z: -0.03 }, hitStructure: null, layer: 'muscle' } as never);
  useSession.getState().setMode('region');
  useSession.setState({ gateVerdict: 'SAFE' });
  useScene.setState({ sheet: null, freeTexts: [], draft: null });
  let tree!: ReturnType<typeof create>;
  act(() => { tree = create(createElement(SceneHostContext.Provider, { value: true }, createElement(Basics))); });
  await act(async () => {
    useScene.getState().sheet?.chat?.onFreeText?.('some words');
    for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0));
  });
  expect(useSession.getState().answers.find((a) => a.questionId === 'Q_BASICS_WHEN')).toBeUndefined();
  expect(useWriteIn.getState().entries).toHaveLength(1);
  expect(fetchSpy).toHaveBeenCalledWith(expect.stringContaining('/answers/match'), expect.anything());
  act(() => tree.unmount());
  forceChatUiForTests(null);
  useServer.setState({ status: 'disconnected', identity: null, api: null, recentIntakeIds: [] });
});
