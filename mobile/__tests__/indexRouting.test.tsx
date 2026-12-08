import { act, create } from 'react-test-renderer';
import Index from '../src/app/index';
import { useServer } from '../src/server/connection';
import { useStartChoice } from '../src/server/startChoice';
import { useSettings } from '../src/store/settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let tree: ReturnType<typeof create>;
const target = () => tree.root.findByType('Redirect' as never).props.href;
const render = async () => { await act(async () => { tree = create(<Index />); }); };
const identity = (role: 'patient' | 'doctor' | 'physiotherapist') =>
  useServer.setState({ status: 'connected', identity: { id: 'u1', role } as never });

beforeEach(() => {
  useServer.getState().disconnect();
  useSettings.setState({ language: 'en', signedIn: true, consented: false });
  useStartChoice.setState({ chosen: false });
});
afterEach(() => { act(() => tree.unmount()); useServer.getState().disconnect(); });

test('no language yet does not open a language page: sign-in comes first (Taha, 2026-12-08)', async () => {
  useSettings.setState({ language: null, signedIn: false });
  await render();
  expect(target()).toBe('/login');
});
test('not signed in goes to login', async () => {
  useSettings.setState({ signedIn: false });
  await render();
  expect(target()).toBe('/login');
});
// every fresh start asks how to start, so a doctor can sign in first (Taha, 2026-12-01)
test('a fresh start with no server identity asks to sign in, also after an earlier sign-in', async () => {
  await render();
  expect(target()).toBe('/login');
});
test('an offline demo user (no server identity) is a patient who still gives consent first', async () => {
  useStartChoice.getState().choose();
  await render();
  expect(target()).toBe('/consent');
});
test('a consented patient goes home', async () => {
  useSettings.setState({ consented: true });
  identity('patient');
  await render();
  expect(target()).toBe('/home');
});
test('a doctor goes to /doctor, with no consent step', async () => {
  identity('doctor');
  await render();
  expect(target()).toBe('/doctor');
});
test('a physiotherapist goes to /physio', async () => {
  identity('physiotherapist');
  await render();
  expect(target()).toBe('/physio');
});
