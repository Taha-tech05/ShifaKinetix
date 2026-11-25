import { useServer } from './connection';
import type { Role } from '../storage/roles';

/**
 * The server connection when the SERVER says this account has this role, else null. The app's own settings and anything the user
 * picked are never consulted. Every role-only screen starts with this and shows nothing and requests nothing when it is null.
 */
export function useRoleApi(role: Role) {
  const { status, identity, api } = useServer();
  return status === 'connected' && identity?.role === role && api ? { api, identity } : null;
}
