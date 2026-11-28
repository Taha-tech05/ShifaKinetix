// The demo has every region enabled. The tests of the fail-closed guard switch regions off with the same flag the registry uses, so the
// "a disabled region reaches nothing" behaviour stays covered. Jest gives each test file its own module registry.
import { REGIONS, REGION_KEYS } from '../../src/regions/registry';
import type { RegionKey } from '../../src/regions/registry';

/** Enables exactly these regions. Returns a function that puts the flags back. */
export function onlyEnabled(...keys: RegionKey[]): () => void {
  const before = REGION_KEYS.map((k) => [k, REGIONS[k].enabled] as const);
  for (const k of REGION_KEYS) REGIONS[k].enabled = keys.includes(k);
  return () => {
    for (const [k, enabled] of before) REGIONS[k].enabled = enabled;
  };
}
