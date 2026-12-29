import { useTranslation } from 'react-i18next';
import { formatCount } from '@/lib/formatCount';
import { ProgressBar, Tooltip } from '@/components/ui';
import { CharacterLink } from '@/features/entities';
import { useTicker } from '@/lib/ticker';
import { formatDuration } from '@/lib/duration';
import type { IndustryJob } from '@/esi/endpoints';
import { isJobDone, jobProgress, secondsRemaining, JOBS_TICK_MS } from './jobs';

export function JobProgressCell({
  job,
  label,
  tone,
}: {
  job: Pick<IndustryJob, 'start_date' | 'end_date'>;
  label: string;
  tone: 'accent' | 'warning' | 'success';
}) {
  const now = useTicker(JOBS_TICK_MS);
  const progress = Math.round(jobProgress(job, now) * 100);
  return (
    <span className="flex items-center gap-2 max-sm:w-full">
      <ProgressBar
        label={label}
        value={progress}
        tone={tone}
        className="w-16 shrink-0 max-sm:w-auto max-sm:flex-1 sm:w-24"
      />
      <span className="w-[5ch] shrink-0 whitespace-nowrap tabular-nums text-text-dim sm:w-8 sm:text-right">
        {progress}%
      </span>
    </span>
  );
}

export function JobEndsInCell({
  job,
  doneLabel,
}: {
  job: Pick<IndustryJob, 'end_date'>;
  doneLabel: string;
}) {
  const now = useTicker(JOBS_TICK_MS);
  return isJobDone(job, now) ? doneLabel : formatDuration(secondsRemaining(job, now));
}

export function RunsCount({ runs }: { runs: number }) {
  const { t } = useTranslation();
  return (
    <>
      {formatCount(runs)}
      <span className="sm:hidden"> {t('industry.jobsRunsUnit', { count: runs })}</span>
    </>
  );
}

export function JobCharacterChip({ id, name }: { id: number; name: string }) {
  return (
    <span className="ml-1.5 max-w-[calc(100%-0.375rem)] min-w-0 rounded-xs bg-panel-2 px-1 py-0.5 text-[0.6875rem]">
      <Tooltip content={name}>
        <CharacterLink id={id} className="block truncate">
          {name}
        </CharacterLink>
      </Tooltip>
    </span>
  );
}
