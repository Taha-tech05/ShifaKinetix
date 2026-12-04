// Presentation switch only: the trace never changes the safety check. Keep it off until the documented phone and coverage conditions
// are met; a demo build opts in explicitly with EXPO_PUBLIC_PAIN_TRACE=1.
export const painTraceEnabled = (): boolean => process.env.EXPO_PUBLIC_PAIN_TRACE === '1';
