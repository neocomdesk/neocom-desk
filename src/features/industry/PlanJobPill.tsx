import { useTranslation } from 'react-i18next';
import { Pill } from '@/components/ui/Pill';
import { formatCountdown } from '@/lib/duration';
import type { PlanJobStatus } from './planJob';

export function PlanJobPill({ job }: { job: PlanJobStatus }) {
  const { t } = useTranslation();
  return (
    <Pill tone={job.ready ? 'success' : 'accent'} className="whitespace-nowrap">
      {job.ready
        ? t('industry.jobReady')
        : t('industry.jobLeft', { time: formatCountdown(job.secondsLeft) })}
    </Pill>
  );
}
