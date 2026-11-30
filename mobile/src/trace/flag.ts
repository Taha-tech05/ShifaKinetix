// The switch for the pain trace. A presentation switch only: the trace never changes the safety check. On in every build (demo
// decision of 2026-11-30: no dev-only flags). EXPO_PUBLIC_PAIN_TRACE=0 turns it off: there is then no way to the screen, and a
// direct link goes to the normal next step.
export const painTraceEnabled = (): boolean => process.env.EXPO_PUBLIC_PAIN_TRACE !== '0';
