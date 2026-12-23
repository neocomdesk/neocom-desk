import { useTranslation } from 'react-i18next';
import { formatCountdown } from '@/lib/duration';
import { useTimeZone } from '@/lib/timeFormat';
import { formatCalendarTimestamp } from '@/lib/timestamp';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';

export function BusyUntil({ endMs }: { endMs: number }) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const now = useTicker(MINUTE_MS);
  const remaining = Math.max(0, (endMs - now) / 1000);
  return (
    <span className="text-[0.6875rem] text-warning tabular-nums">
      {t('industry.ownedBlueprintsInJobUntil', {
        time: formatCalendarTimestamp(new Date(endMs), timeZone),
        remaining: formatCountdown(remaining),
      })}
    </span>
  );
}
