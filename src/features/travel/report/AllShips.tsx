import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/ui';
import { Disclosure } from '@/components/ui/Disclosure';
import { tableRows } from '@/engine/pilotList/dscanThreats';
import type { HullCount } from '@/engine/pilotList/dscanWorth';
import type { DscanRow } from '@/engine/pilotList/parsePilotPaste';
import type { ScanChanges } from '@/engine/pilotList/scanCompare';
import { FleetBoard } from '../FleetBoard';
import type { ShipData } from './shipData';
import { rangeText, R } from './text';

export function AllShips({
  rows,
  ships,
  changes,
  previous,
  trackHistory,
  wormholeSpace,
  groupLabel,
  voice,
}: {
  rows: readonly DscanRow[];
  ships: ShipData;
  changes: ScanChanges | null | undefined;
  previous: HullCount[] | null | undefined;
  trackHistory: boolean;
  wormholeSpace: boolean;
  groupLabel: (groupId: number) => string;
  voice: string | undefined;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const listed = tableRows(rows, ships.infoOf);
  const total = listed.reduce((sum, row) => sum + row.count, 0);
  const board = (
    <FleetBoard
      rows={rows}
      previous={previous}
      trackHistory={trackHistory}
      wormholeSpace={wormholeSpace}
    />
  );
  if (total === 0) return board;
  const gone = (changes?.hulls ?? []).filter((change) => change.fewer > 0);
  const label = t(`${R}all.title`);
  return (
    <Disclosure
      label={t(`${R}all.titleCount`, { total })}
      expanded={open}
      onToggle={() => setOpen((value) => !value)}
    >
      <DataTable
        label={label}
        rows={listed}
        rowKey={(row) => `${row.typeId}-${row.onGrid}`}
        groupBy={{
          key: (row) => (row.onGrid ? 'on' : 'off'),
          renderHeader: (group) =>
            t(group[0].onGrid ? `${R}all.onGrid` : `${R}all.offGrid`, { context: voice }),
          defaultExpanded: () => true,
          minSize: 1,
          allWidths: true,
        }}
        columns={[
          {
            id: 'hull',
            header: t(`${R}all.ship`),
            primary: true,
            render: (row) =>
              row.count > 1
                ? `${ships.nameOf(row.typeId)} ×${row.count}`
                : ships.nameOf(row.typeId),
          },
          {
            id: 'role',
            header: t(`${R}all.class`),
            render: (row) => (row.groupId === null ? '—' : groupLabel(row.groupId) || '—'),
          },
          {
            id: 'where',
            header: t(`${R}all.distance`),
            render: (row) => rangeText(row.minKm, row.maxKm) ?? '—',
          },
        ]}
      />
      {gone.length > 0 && (
        <p className="px-3 py-2 text-xs text-text-dim">
          {t(`${R}all.gone`, {
            list: gone.map((change) => `${change.fewer} ${ships.nameOf(change.typeId)}`).join(', '),
            context: voice,
          })}
        </p>
      )}
      <div className="p-3">{board}</div>
    </Disclosure>
  );
}
