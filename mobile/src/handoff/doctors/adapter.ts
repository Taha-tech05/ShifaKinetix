// FIXTURE. Three made-up demo doctors in a fixed order. Nothing is sent anywhere, and it never says it was. Replace when the
// server has the directory and assignment routes (docs/pending.md SD-4 and SD-5).
import type { DemoDoctor, DoctorDirectory } from '../contract';

const DEMO_DOCTORS: readonly DemoDoctor[] = [
  { id: 'demo-a', letter: 'A', demo: true },
  { id: 'demo-b', letter: 'B', demo: true },
  { id: 'demo-c', letter: 'C', demo: true },
];

export const doctorDirectory: DoctorDirectory = {
  list: async () => [...DEMO_DOCTORS],
  assign: async () => ({ status: 'not_sent' }),
};
