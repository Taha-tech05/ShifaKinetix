// Flags OFF (the release default): free text behaves exactly as before and no network call is made. Draft, awaiting clinician review.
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

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it('the test environment has both free-text flags off', () => {
  expect(FREE_TEXT_COMPOSER).toBe(false);
  expect(FREE_TEXT_ON_RED_FLAG).toBe(false);
});

it('basics: a typed text is Not sure (unknown, null) plus the old bubble, with no network call and no write-in entry', () => {
  const fetchSpy = jest.fn(async () => json(MATCH_RESPONSE));
  useServer.setState({ status: 'connected', identity: { id: 'p1', role: 'patient' } as never, recentIntakeIds: ['intake-1'],
    api: new ApiClient('https://demo.example', 'tok', fetchSpy as unknown as typeof fetch, false, 200) });
  forceChatUiForTests(true);
  useWriteIn.getState().reset();
  useSession.getState().reset();
  useScene.setState({ sheet: null, freeTexts: [], draft: null });
  let tree!: ReturnType<typeof create>;
  act(() => { tree = create(createElement(SceneHostContext.Provider, { value: true }, createElement(Basics))); });
  act(() => useScene.getState().sheet?.chat?.onFreeText?.('some words'));
  expect(useSession.getState().answers.find((a) => a.questionId === 'Q_BASICS_WHEN')).toMatchObject({ state: 'unknown', value: null });
  expect(useScene.getState().freeTexts.map((f) => f.text)).toEqual(['some words']);
  expect(useWriteIn.getState().entries).toEqual([]);
  expect(fetchSpy).not.toHaveBeenCalled();
  act(() => tree.unmount());
  forceChatUiForTests(null);
  useServer.setState({ status: 'disconnected', identity: null, api: null, recentIntakeIds: [] });
});
