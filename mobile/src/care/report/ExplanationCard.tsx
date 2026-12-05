// The plain-language explanation of the result (redesign, Taha 2026-12-05). While an optional phrasing is loading it shows a
// three-line skeleton, then the text. The result screen has no asynchronous phrasing today, so it passes loading={false} and the
// existing explanation is shown at once.
import type { ReactNode } from 'react';
import { useT } from '../../store/settings';
import { SkeletonLines } from '../../ui/motion';
import { ReportCard } from './ReportCard';

export function ExplanationCard({ loading = false, index = 0, children }: { loading?: boolean; index?: number; children?: ReactNode }) {
  const t = useT();
  return (
    <ReportCard title={t('uxReport.explanationTitle')} index={index} testID="explanation-card">
      {loading ? <SkeletonLines lines={3} testID="explanation-loading" label={t('uxReport.explanationLoading')} /> : children}
    </ReportCard>
  );
}
