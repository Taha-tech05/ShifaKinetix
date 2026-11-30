// Software policy for the pain trace (Taha, 2026-11-30). NOT medical thresholds. Draft, awaiting clinician review.
/** The most follow-up muscle questions a trace asks (also inside the narrowing's own cap on questions and movements). */
export const MAX_FOLLOW_UPS = 6;
/** More traced muscles than this is "too many": a doctor-facing flag and fixed guidance, never a change of care level. */
export const TOO_MANY_CANDIDATES = 8;
/** The starting value of a traced muscle: weaker than a tapped sub-region (0.05) or structure (0.15). A match score, not a probability. */
export const TRACE_PRIOR = 0.03;
