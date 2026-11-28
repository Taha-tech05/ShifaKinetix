import { t } from '../i18n';
import { REGIONS, REGION_KEYS, enabledRegionKeys } from './registry';

/**
 * Shown for a tap that is not on a region. With every region on, it simply asks for a tap on the painful area. If a region is ever
 * switched off, it says which areas the demo covers (the names come from the registry).
 */
export function outOfScopeMessage(): string {
  const enabled = enabledRegionKeys();
  if (enabled.length === REGION_KEYS.length) return t('body.tapArea');
  const names = enabled.flatMap((k) => { const key = REGIONS[k].nameKey; return key ? [t(key)] : []; });
  return t('body.outOfScope', { regions: names.join(', ') });
}
