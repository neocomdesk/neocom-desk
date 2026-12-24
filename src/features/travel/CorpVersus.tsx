import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { DAY_HOURS } from '@/engine/activityHours';
import { useActiveCorporationId } from '@/features/corp/owner';
import { InfoSection } from '@/features/entities/systemInfo/InfoSection';
import { HoursCompared } from '@/features/entities/systemInfo/KillWeek';
import { NO_DATA } from '@/features/entities/systemInfo/StatTile';
import { chunk } from '@/lib/chunk';
import { formatNumber } from '@/lib/numberLocale';
import { formatUtcDay } from '@/lib/timestamp';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { KillGroupReport } from '../../../functions/src/killIndexKeys';
import { killsOf, readGroupReport } from './groupReport';

const NUMBER_CELL = 'py-1 pl-3 text-right tabular-nums';

export function CorpVersus({
  theirs,
  groupId,
  memberIds,
}: {
  theirs: KillGroupReport;
  groupId: number;
  memberIds: readonly number[] | null;
}) {
  const { t } = useTranslation();
  const ownId = useActiveCorporationId();
  const compared =
    ownId !== null && ownId !== groupId && memberIds !== null && !memberIds.includes(ownId);
  const loadOwn = useCallback(
    () => (ownId === null ? Promise.resolve(null) : readGroupReport('corporations', ownId)),
    [ownId]
  );
  const ours = useKeyedLoad(compared ? String(ownId) : null, loadOwn).data?.report;
  if (!compared || !ours?.victims || !theirs.victims) return null;

  const ourKills = killsOf(ours, groupId);
  const theirKills = killsOf(theirs, ownId);
  const date = (day: string | null) => (day === null ? NO_DATA : formatUtcDay(day));
  const you = t('killReport.versus.you');
  const them = t('killReport.versus.them');
  const rows: [label: string, ours: string, theirs: string][] = [
    [t('killReport.versus.killed'), formatNumber(ourKills.kills), formatNumber(theirKills.kills)],
    [t('killReport.versus.latest'), date(ourKills.lastDay), date(theirKills.lastDay)],
    [t('killReport.kills'), formatNumber(ours.kills[0]), formatNumber(theirs.kills[0])],
    [t('killReport.losses'), formatNumber(ours.losses[0]), formatNumber(theirs.losses[0])],
  ];

  return (
    <InfoSection title={t('killReport.versus.title')}>
      <table className="w-full max-w-xl text-sm" aria-label={t('killReport.versus.title')}>
        <thead>
          <tr className="text-xs text-text-dim">
            <td />
            <th scope="col" className="py-1 pl-3 text-right font-normal">
              {you}
            </th>
            <th scope="col" className="py-1 pl-3 text-right font-normal">
              {them}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, our, their]) => (
            <tr key={label} className="border-t border-line">
              <th scope="row" className="py-1 text-left font-normal text-text-dim">
                {label}
              </th>
              <td className={NUMBER_CELL}>{our}</td>
              <td className={NUMBER_CELL}>{their}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3">
        <HoursCompared
          rows={[
            { label: you, weekHours: chunk(ours.hours, DAY_HOURS) },
            { label: them, weekHours: chunk(theirs.hours, DAY_HOURS) },
          ]}
        />
      </div>
    </InfoSection>
  );
}
