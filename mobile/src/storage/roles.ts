/** The account roles the SERVER knows. The app only ever reads a role from the server (`/auth/me`); it never asks for one. */
export type Role = 'patient' | 'doctor' | 'physiotherapist';
export const ROLES: readonly Role[] = ['patient', 'doctor', 'physiotherapist'];
