import { Stack } from 'expo-router';
import { RoleGate } from '../../server/RoleGate';

/** Everything under /doctor is for server-confirmed doctors only. The five tabs are in (tabs); the rest open over them. */
export default function DoctorLayout() {
  return (
    <RoleGate role="doctor">
      <Stack screenOptions={{ headerShown: false }} />
    </RoleGate>
  );
}
