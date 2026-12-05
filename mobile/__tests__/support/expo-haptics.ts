// expo-haptics stand-in for jest: every call resolves and does nothing.
export const NotificationFeedbackType = { Success: 'success', Warning: 'warning', Error: 'error' } as const;
export const ImpactFeedbackStyle = { Light: 'light', Medium: 'medium', Heavy: 'heavy' } as const;
export const notificationAsync = async (_t?: unknown) => undefined;
export const impactAsync = async (_s?: unknown) => undefined;
export const selectionAsync = async () => undefined;
