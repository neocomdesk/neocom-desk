import { useTranslation } from 'react-i18next';
import { DataTable, IskAmount } from '@/components/ui';
import { formatNumber } from '@/lib/numberLocale';
import type { PilotStats } from '@/lib/zkillboard';
import { ShipCell } from './ShipCell';
import { useShipNames } from './useShipNames';
import { DangerLine } from './ZkillStatsSection';

const TABLE = { density: 'compact', responsive: 'table', stickyHeader: false } as const;

export function GroupAllTime({ stats }: { stats: PilotStats }) {
  const { t } = useTranslation();
  const shipName = useShipNames(stats.topShips.map((ship) => ship.shipTypeId));
  const source = t('killReport.allTime.source');
  const rows = [
    { label: t('travel.pilot.kills'), ships: stats.kills, isk: stats.iskDestroyed },
    { label: t('travel.pilot.losses'), ships: stats.losses, isk: stats.iskLost },
    { label: t('killReport.allTime.solo'), ships: stats.soloKills, isk: null },
  ];

  return (
    <div className="grid items-start gap-x-6 gap-y-4 md:grid-cols-2">
      <div className="min-w-0 space-y-3">
        <DataTable
          {...TABLE}
          label={source}
          rows={rows}
          rowKey={(row) => row.label}
          columns={[
            { id: 'side', header: source, render: (row) => row.label },
            {
              id: 'ships',
              header: t('killReport.allTime.ships'),
              align: 'right',
              render: (row) => formatNumber(row.ships),
            },
            {
              id: 'isk',
              header: t('killReport.allTime.isk'),
              align: 'right',
              render: (row) => row.isk !== null && <IskAmount value={row.isk} />,
            },
          ]}
        />
        {stats.dangerRatio !== null && <DangerLine ratio={stats.dangerRatio} />}
      </div>
      {stats.topShips.length > 0 && (
        <DataTable
          {...TABLE}
          label={t('travel.pilot.topShips')}
          rows={stats.topShips}
          rowKey={(ship) => ship.shipTypeId}
          columns={[
            {
              id: 'ship',
              header: t('travel.pilot.topShips'),
              render: ({ shipTypeId }) => (
                <ShipCell typeId={shipTypeId} name={shipName(shipTypeId)} />
              ),
            },
            {
              id: 'kills',
              header: t('travel.pilot.kills'),
              align: 'right',
              render: (ship) => formatNumber(ship.kills),
            },
          ]}
        />
      )}
    </div>
  );
}
