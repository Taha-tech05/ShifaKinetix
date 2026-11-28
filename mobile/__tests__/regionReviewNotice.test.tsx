import { act, create } from 'react-test-renderer';
import { RegionReviewNotice } from '../src/regions/RegionReviewNotice';
import { REGIONS } from '../src/regions/registry';
import { ThemeProvider } from '../src/ui/ThemeProvider';
import { setLanguage } from '../src/i18n';
import { onlyEnabled } from './support/regions';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterAll(() => setLanguage('en'));
onlyEnabled('shoulder');

const texts = (id: string | null) => {
  let tree!: ReturnType<typeof create>;
  act(() => { tree = create(<ThemeProvider><RegionReviewNotice regionId={id} /></ThemeProvider>); });
  const out = JSON.stringify(tree.toJSON());
  act(() => tree.unmount());
  return out ?? '';
};

describe('RegionReviewNotice', () => {
  it('shows the draft line for an enabled draft region', () => {
    expect(texts('shoulder_left')).toContain('awaiting clinician review');
  });
  it('shows nothing for a disabled or unknown region, or once reviewed', () => {
    expect(texts('knee_left')).not.toContain('awaiting');
    expect(texts(null)).not.toContain('awaiting');
    REGIONS.shoulder.reviewStatus = 'reviewed';
    try { expect(texts('shoulder_left')).not.toContain('awaiting'); } finally { REGIONS.shoulder.reviewStatus = 'draft'; }
  });
});
