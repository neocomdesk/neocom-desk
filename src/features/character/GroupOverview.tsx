import { useTranslation } from 'react-i18next';
import { Spinner } from '@/components/ui';
import { InfoFold } from '@/features/entities/systemInfo/InfoFold';
import { NO_DATA, StatTile } from '@/features/entities/systemInfo/StatTile';
import { GroupCombat } from '@/features/travel/GroupCombat';
import type { KillReportRead } from '@/features/travel/groupReport';
import {
  ZkillRatioMeters,
  ZkillStatsSection,
  ZkillTopShips,
} from '@/features/travel/ZkillStatsSection';
import { gangText } from '@/features/travel/zkillFigures';
import { formatNumber } from '@/lib/numberLocale';
import type { PilotStatsResult } from '@/lib/zkillboard';

export function GroupOverview({
  subject,
  groupId,
  memberIds,
  size,
  combat,
  loading,
  stats,
}: {
  subject: 'corporation' | 'alliance';
  groupId: number;
  memberIds: readonly number[] | null;
  size: { label: string; value: string; sub?: string };
  combat: KillReportRead | null;
  loading: boolean;
  stats: PilotStatsResult | null;
}) {
  const { t } = useTranslation();
  const ready = stats?.kind === 'stats' ? stats.stats : null;
  const month = (figures: readonly [number, number] | undefined) => ({
    value: figures ? formatNumber(figures[0]) : NO_DATA,
    sub:
      figures && t('killReport.before', { count: figures[1], formatted: formatNumber(figures[1]) }),
  });

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:auto-cols-fr md:grid-flow-col md:grid-cols-none">
        <StatTile {...size} />
        {(combat || loading) && (
          <>
            <StatTile
              label={t('killReport.kills')}
              {...month(combat?.report.kills)}
              valueClassName="text-isk-pos"
            />
            <StatTile
              label={t('killReport.losses')}
              {...month(combat?.report.losses)}
              valueClassName="text-isk-neg"
            />
          </>
        )}
        {ready && ready.gangRatio !== null && (
          <StatTile
            label={t('travel.pilot.gangMeter')}
            value={gangText(t, ready.gangRatio)}
            sub={t('publicInfo.allTime')}
          />
        )}
      </div>
      {loading && <Spinner size="sm" showLabel label={t('travel.pilot.ships.loading')} />}
      {combat && <GroupCombat read={combat} groupId={groupId} memberIds={memberIds} />}
      <InfoFold
        title={t('publicInfo.allTime')}
        summary={
          ready &&
          [
            t('travel.pilot.allTime.kills', { value: formatNumber(ready.kills) }),
            t('travel.pilot.allTime.losses', { value: formatNumber(ready.losses) }),
          ].join(' · ')
        }
        openByDefault={!combat && !loading}
      >
        <div className="space-y-4">
          <ZkillStatsSection stats={stats} subject={subject} />
          {ready && <ZkillRatioMeters stats={ready} />}
          {ready && ready.topShips.length > 0 && <ZkillTopShips ships={ready.topShips} />}
        </div>
      </InfoFold>
    </>
  );
}
