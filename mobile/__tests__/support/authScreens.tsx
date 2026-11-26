import { act } from 'react-test-renderer';
import type { create } from 'react-test-renderer';

/** Shared helpers for the login/register screen tests. */
export const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status });
type Tree = ReturnType<typeof create>;

export const text = (tree: Tree) => JSON.stringify(tree.toJSON());
export async function press(tree: Tree, label: string) {
  const b = tree.root.findAll((n) => (n.type as unknown) === 'Pressable' && n.props.accessibilityLabel === label)[0];
  expect(b).toBeDefined();
  await act(async () => { await b.props.onPress(); });
}
export const input = (tree: Tree, label: string) =>
  tree.root.findAll((n) => (n.type as unknown) === 'TextInput' && n.props.accessibilityLabel === label)[0];
export async function enter(tree: Tree, label: string, value: string) {
  const i = input(tree, label);
  expect(i).toBeDefined();
  await act(async () => { i.props.onChangeText(value); });
}

/** Answers like the server: /health, /auth/login, /auth/register, /auth/me (role fixed per account). */
export function fakeServer(request: jest.SpyInstance, role: 'patient' | 'doctor' | 'physiotherapist', opts: { loginStatus?: number; code?: string } = {}) {
  request.mockImplementation(async (url: string) => {
    if (url.endsWith('/health')) return json({ status: 'ok' });
    if (url.endsWith('/auth/login') || url.endsWith('/auth/register')) {
      return opts.loginStatus && opts.loginStatus !== 200
        ? json({ detail: { code: opts.code } }, opts.loginStatus)
        : json({ token: 't-1', tokenType: 'Bearer', user: { id: 'u1', role } });
    }
    if (url.endsWith('/auth/me')) return json({ id: 'u1', role });
    return json({}, 404);
  });
}
