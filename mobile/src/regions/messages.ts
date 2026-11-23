import { t } from '../i18n';
import { REGIONS, enabledRegionKeys } from './registry';

/** "This area is part of the full project. The demo covers the shoulder only." The covered regions come from the registry. */
export function outOfScopeMessage(): string {
  const names = enabledRegionKeys().flatMap((k) => { const key = REGIONS[k].nameKey; return key ? [t(key)] : []; });
  return t('body.outOfScope', { regions: names.join(', ') });
}
