import { Stack } from 'expo-router';
import { RoleGate } from '../../server/RoleGate';

/** Everything under /doctor is for server-confirmed doctors only. */
export default function DoctorLayout() {
  return (
    <RoleGate role="doctor">
      <Stack screenOptions={{ headerShown: false }} />
    </RoleGate>
  );
}
