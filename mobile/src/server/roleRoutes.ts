import { useSettings } from '../store/settings';
import type { Role } from '../storage/roles';

/** Where each role lands. The /doctor and /physio route folders belong to other workstreams. */
export function routeForRole(role: Role, consented: boolean): string {
  if (role === 'doctor') return '/doctor';
  if (role === 'physiotherapist') return '/physio';
  return consented ? '/home' : '/consent';
}

/** The first screen for this role (a patient keeps the consent step first). The role comes from the server, never from a picker. */
export const homeRouteFor = (role: Role): never => routeForRole(role, useSettings.getState().consented) as never;
