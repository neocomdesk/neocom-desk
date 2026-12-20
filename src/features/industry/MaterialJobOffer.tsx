import { useTranslation } from 'react-i18next';
import { formatCount } from '@/lib/formatCount';

export function JobBreakdown({ assets, jobs }: { assets: number; jobs: number }) {
  const { t } = useTranslation();
  if (!jobs) return null;
  return (
    <span className="whitespace-pre-line text-xs text-text-dim">
      {t('industry.jobBreakdown', { assets: formatCount(assets), jobs: formatCount(jobs) })}
    </span>
  );
}

export function JobsElsewhere({ count, className }: { count: number; className?: string }) {
  const { t } = useTranslation();
  return count > 0 ? (
    <p className={`text-xs text-text-dim ${className ?? ''}`}>
      {t('industry.jobsElsewhere', { count })}
    </p>
  ) : null;
}
