// The switch for the pain trace screen. An environment value, so a release build for the demo can show it (decision DEC-4). Off unless
// the build sets EXPO_PUBLIC_PAIN_TRACE=1. With it off there is no way to the screen, and a direct link goes to the normal next step.
export const painTraceEnabled = (): boolean => process.env.EXPO_PUBLIC_PAIN_TRACE === '1';
