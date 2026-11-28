import { homeRouteFor, routeForRole } from '../src/server/roleRoutes';
import { useSettings } from '../src/store/settings';

test('each role has its own home', () => {
  expect(routeForRole('doctor', false)).toBe('/doctor');
  expect(routeForRole('physiotherapist', true)).toBe('/physio');
  expect(routeForRole('patient', false)).toBe('/consent');
  expect(routeForRole('patient', true)).toBe('/home');
});
test('homeRouteFor reads the consent setting for a patient only', () => {
  useSettings.setState({ consented: false });
  expect(homeRouteFor('patient')).toBe('/consent');
  useSettings.setState({ consented: true });
  expect(homeRouteFor('patient')).toBe('/home');
  expect(homeRouteFor('doctor')).toBe('/doctor');
});
