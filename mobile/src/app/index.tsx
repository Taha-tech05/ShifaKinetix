import { Redirect } from 'expo-router';
import { routeForRole } from '../server/roleRoutes';
import { useServer } from '../server/connection';
import { useSettings } from '../store/settings';

/** Entry gate: language, then sign-in, then the home of the role the SERVER confirmed. Offline demo (no server identity) is a patient. */
export default function Index() {
  const { language, signedIn, consented } = useSettings();
  const role = useServer((s) => s.identity?.role) ?? 'patient';
  if (!language) return <Redirect href="/language" />;
  if (!signedIn) return <Redirect href="/login" />;
  return <Redirect href={routeForRole(role, consented) as never} />;
}
