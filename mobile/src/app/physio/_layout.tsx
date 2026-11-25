import { Stack } from 'expo-router';
import { RoleGate } from '../../server/RoleGate';

/** Everything under /physio is for server-confirmed physiotherapists only. */
export default function PhysioLayout() {
  return (
    <RoleGate role="physiotherapist">
      <Stack screenOptions={{ headerShown: false }} />
    </RoleGate>
  );
}
