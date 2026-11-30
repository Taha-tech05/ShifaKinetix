// Which of the region's FIXED muscle questions to ask about a set of traced muscles, chosen by rule, never by a model. The choice
// depends only on the set and the question bank, not on any answer, so "Not sure" changes nothing. Draft.
import { discriminatorIds, supportsOf } from '../narrowing/bank';
import type { RegionKey } from '../regions/registry';
import type { Side } from '../regions/types';
import { MAX_FOLLOW_UPS } from './policy';

/** For each muscle, the questions of the bank that speak for it: what the questions can know about it. */
function signatures(key: RegionKey, side: Side, muscles: readonly string[]): Map<string, string> {
  const bank = discriminatorIds(key).map((id) => [id, new Set(supportsOf(id, side, key))] as const);
  return new Map(muscles.map((m) => [m, bank.filter(([, yes]) => yes.has(m)).map(([id]) => id).join('|')]));
}

/**
 * The questions to ask, in order. Each one is the unused question that separates the most pairs of muscles not yet told apart
 * (for the first, the most even split); ties go to the bank's order. A question that tells no new pair apart, including one every
 * muscle answers the same way, is never asked. At most MAX_FOLLOW_UPS, never a repeat. Fewer than two muscles: none.
 */
export function followUpOrder(key: RegionKey, side: Side, muscles: readonly string[], max: number = MAX_FOLLOW_UPS): string[] {
  const bank = discriminatorIds(key).map((id) => [id, new Set(supportsOf(id, side, key))] as const);
  let groups: string[][] = muscles.length > 1 ? [[...muscles]] : [];
  const chosen: string[] = [];
  while (chosen.length < max && groups.length > 0) {
    let best: { id: string; yes: Set<string>; pairs: number } | null = null;
    for (const [id, yes] of bank) {
      if (chosen.includes(id)) continue;
      const pairs = groups.reduce((sum, g) => {
        const n = g.filter((m) => yes.has(m)).length;
        return sum + n * (g.length - n);
      }, 0);
      if (pairs > 0 && (!best || pairs > best.pairs)) best = { id, yes, pairs };
    }
    if (!best) break;
    const { id, yes } = best;
    chosen.push(id);
    groups = groups.flatMap((g) => [g.filter((m) => yes.has(m)), g.filter((m) => !yes.has(m))]).filter((g) => g.length > 1);
  }
  return chosen;
}

/** Groups of muscles that no question in the bank can tell apart (two or more each). Each group is listed in id order. */
export function inseparable(key: RegionKey, side: Side, muscles: readonly string[]): string[][] {
  const bySignature = new Map<string, string[]>();
  for (const [muscle, signature] of signatures(key, side, muscles)) bySignature.set(signature, [...(bySignature.get(signature) ?? []), muscle]);
  return [...bySignature.values()].filter((g) => g.length > 1).map((g) => g.sort());
}
