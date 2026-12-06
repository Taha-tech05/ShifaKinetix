import { useState } from 'react';

/**
 * Puts a starting text in the doctor's reply box (presentation only; nothing is sent). It fills the box only while the box is empty or
 * still holds the earlier starting text, so the doctor's own words are never overwritten; when more of the case loads and the starting
 * text changes, an untouched box follows it. A box the doctor emptied stays empty until the starting text itself changes.
 * `value` and `setValue` must be the caller's own state (this adjusts state during render, as React allows for one component).
 */
export function usePrefill(text: string, enabled: boolean, value: string, setValue: (v: string) => void): void {
  const [seen, setSeen] = useState<string | null>(null);
  if (enabled && text && text !== seen) {
    setSeen(text);
    if (value === '' || value === seen) setValue(text);
  }
}
