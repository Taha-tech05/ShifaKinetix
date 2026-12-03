import { Redirect } from 'expo-router';
import { routeForRole } from '../server/roleRoutes';
import { useServer } from '../server/connection';
import { useStartChoice } from '../server/startChoice';
import { useSettings } from '../store/settings';

/** Entry gate: language, then sign-in, then the home of the role the SERVER confirmed. Offline demo (no server identity) is a patient. */
export default function Index() {
  const { language, signedIn, consented } = useSettings();
  const identity = useServer((s) => s.identity);
  const chosen = useStartChoice((s) => s.chosen);
  const role = identity?.role ?? 'patient';
  if (!language) return <Redirect href="/language" />;
  if (!signedIn || (!identity && !chosen)) return <Redirect href="/login" />;
  return <Redirect href={routeForRole(role, consented) as never} />;
}
