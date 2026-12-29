import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/ui';
import { Disclosure } from '@/components/ui/Disclosure';
import { buildFleetBoard } from '@/engine/pilotList/dscanRoles';
import { tableRows, type Where } from '@/engine/pilotList/dscanThreats';
import { formatDistanceRange } from '@/engine/pilotList/formatDistanceKm';
import type { DscanRow } from '@/engine/pilotList/parsePilotPaste';
import type { ScanChanges } from '@/engine/pilotList/scanCompare';
import { wormholeSizeForShipGroup } from '@/engine/route/hullWormholeSize';
import { FleetBoard } from '../FleetBoard';
import type { ShipData } from './shipData';
import { REPORT } from './text';

const HEADER: Record<Where, string> = {
  on: 'all.onGrid',
  off: 'all.offGrid',
  unread: 'all.unread',
};

export function AllShips({
  rows,
  ships,
  changes,
  wormholeSpace,
  nameOf,
  groupLabel,
  voice,
}: {
  rows: readonly DscanRow[];
  ships: ShipData;
  changes: ScanChanges | null | undefined;
  wormholeSpace: boolean;
  nameOf: (typeId: number) => string;
  groupLabel: (groupId: number) => string;
  voice: string | undefined;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const listed = tableRows(rows, ships.infoOf);
  const total = listed.reduce((sum, row) => sum + row.count, 0);
  const board = <FleetBoard rows={rows} ships={ships} wormholeSpace={wormholeSpace} />;
  if (total === 0) return board;
  const hints = new Map(
    buildFleetBoard(rows, ships.infoOf).roles.flatMap((role) =>
      role.hulls.map((hull) => [hull.typeId, hull.nameHint] as const)
    )
  );
  const gone = (changes?.hulls ?? []).filter((change) => change.fewer > 0);
  const label = t(`${REPORT}all.title`);
  return (
    <Disclosure
      label={t(`${REPORT}all.titleCount`, { total })}
      expanded={open}
      onToggle={() => setOpen((value) => !value)}
    >
      <DataTable
        label={label}
        rows={listed}
        stackLayout="dense"
        rowKey={(row) => `${row.typeId}-${row.where}`}
        groupBy={{
          key: (row) => row.where,
          renderHeader: (group) => t(`${REPORT}${HEADER[group[0].where]}`, { context: voice }),
          defaultExpanded: () => true,
          minSize: 1,
          allWidths: true,
        }}
        columns={[
          {
            id: 'hull',
            header: t(`${REPORT}all.ship`),
            primary: true,
            render: (row) => {
              const hint = hints.get(row.typeId);
              return (
                <>
                  {row.count > 1 ? `${nameOf(row.typeId)} ×${row.count}` : nameOf(row.typeId)}
                  {hint != null && (
                    <span className="block text-xs text-text-dim">
                      {t('travel.pilot.dscan.nameHint', { count: hint.count, name: hint.name })}
                    </span>
                  )}
                </>
              );
            },
          },
          {
            id: 'role',
            header: t(`${REPORT}all.class`),
            render: (row) => {
              const none = <span data-dense-omit>—</span>;
              if (row.groupId === null) return none;
              const size = wormholeSpace ? wormholeSizeForShipGroup(row.groupId) : null;
              const parts = [
                groupLabel(row.groupId),
                size === null
                  ? ''
                  : t('travel.pilot.dscan.holeSize', { size: t(`travel.thera.size.${size}`) }),
              ].filter(Boolean);
              return parts.join(' · ') || none;
            },
          },
          {
            id: 'where',
            header: t(`${REPORT}all.distance`),
            cardCorner: true,
            render: (row) =>
              formatDistanceRange(row.minKm, row.maxKm) ??
              (row.where === 'unread' ? (
                '?'
              ) : (
                <span className="max-sm:font-normal max-sm:text-text-faint">—</span>
              )),
          },
        ]}
      />
      {gone.length > 0 && (
        <p className="px-3 py-2 text-xs text-text-dim">
          {t(`${REPORT}all.gone`, {
            list: gone
              .map((change) => `${change.fewer} ${nameOf(change.typeId)}`)
              .join(t(`${REPORT}listSeparator`)),
            context: voice,
          })}
        </p>
      )}
      <div className="p-3">{board}</div>
    </Disclosure>
  );
}
