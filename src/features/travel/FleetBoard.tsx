import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { Caret } from '@/components/ui/Disclosure';
import {
  buildFleetBoard,
  DSCAN_AXIS_KM,
  laneOffset,
  type DscanRole,
  type FleetBoard as FleetBoardData,
  type FleetRole,
} from '@/engine/pilotList/dscanRoles';
import { formatDistanceKm as formatKm } from '@/engine/pilotList/formatDistanceKm';
import type { DscanRow } from '@/engine/pilotList/parsePilotPaste';
import { cx } from '@/lib/cx';
import { DscanMeta } from './DscanMeta';
import { shipHulls, type ShipData } from './report/shipData';
import { useHoleSizes } from './useHoleSizes';

const ROLE_COLOUR: Record<DscanRole, string> = {
  capitals: 'var(--color-kind-order-expiry)',
  industrial: 'var(--color-kind-industry-job)',
  transport: 'var(--color-kind-calendar-event)',
  support: 'var(--color-kind-planet-extraction)',
  dps: 'var(--color-kind-contract-expiry)',
  drones: 'var(--color-kind-skill-training)',
  structures: 'var(--color-kind-moon-chunk)',
};

export function FleetBoard({
  rows,
  ships,
  wormholeSpace = false,
}: {
  rows: readonly DscanRow[];
  ships: ShipData;
  wormholeSpace?: boolean;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const lanesId = useId();
  const board = useMemo(() => buildFleetBoard(rows, ships.infoOf), [rows, ships]);
  const hulls = useMemo(() => shipHulls(board), [board]);
  const holes = useHoleSizes(hulls, wormholeSpace);
  const names = new Map(hulls.map(({ typeId }) => [typeId, ships.nameOf(typeId)]));

  if (board.roles.length === 0) {
    return (
      <EmptyState
        title={t('travel.pilot.dscan.emptyTitle')}
        hint={t('travel.pilot.dscan.emptyHint')}
      />
    );
  }

  return (
    <div className="space-y-4">
      <ShareBar
        board={board}
        expanded={expanded}
        lanesId={lanesId}
        onToggle={() => setExpanded((open) => !open)}
      />
      <DscanMeta hulls={hulls} names={names} holes={holes} />
      {board.leftOut > 0 && (
        <p className="text-xs text-text-dim">
          {t('travel.pilot.dscan.leftOut', { count: board.leftOut })}
        </p>
      )}
      <p className="text-xs text-text-dim">{t('travel.pilot.dscan.readout.caveat')}</p>
    </div>
  );
}

function ShareBar({
  board,
  expanded,
  lanesId,
  onToggle,
}: {
  board: FleetBoardData;
  expanded: boolean;
  lanesId: string;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={lanesId}
        onClick={onToggle}
        className={cx(
          'block min-h-9 w-full space-y-2 rounded-xs border border-line p-3 text-left',
          rowInteractiveClassName,
          focusRingInsetClassName
        )}
      >
        <span className={cx(eyebrowClassName, 'flex items-center gap-1.5')}>
          <Caret expanded={expanded} />
          {t('travel.pilot.dscan.boardLabel')}
        </span>
        <span aria-hidden="true" className="flex h-5 gap-0.5 overflow-hidden rounded-xs">
          {board.roles.map((r) => (
            <span
              key={r.role}
              style={{ flexGrow: r.total, backgroundColor: ROLE_COLOUR[r.role] }}
              className="min-w-1"
            />
          ))}
        </span>
        <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {board.roles.map((r) => (
            <span key={r.role} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                style={{ backgroundColor: ROLE_COLOUR[r.role] }}
                className="size-2.5 shrink-0 rounded-xs"
              />
              {t(`travel.pilot.dscan.role.${r.role}`)}{' '}
              <span className="text-text-dim tabular-nums">
                {t('travel.pilot.dscan.legendEntry', {
                  count: r.total,
                  percent: Math.round(r.percent),
                })}
              </span>
            </span>
          ))}
        </span>
      </button>
      <div id={lanesId} hidden={!expanded} className="mt-3 space-y-1 px-1">
        {expanded && <Lanes roles={board.roles} />}
      </div>
    </div>
  );
}

const AXIS_TICKS = [0, 50, 100, DSCAN_AXIS_KM];

function Lanes({ roles }: { roles: readonly FleetRole[] }) {
  const { t } = useTranslation();
  return (
    <>
      <h3 className={eyebrowClassName}>{t('travel.pilot.dscan.lanesTitle')}</h3>
      {roles.map((r) => {
        const label = t(`travel.pilot.dscan.role.${r.role}`);
        const summary =
          r.distancesKm.length === 0
            ? t('travel.pilot.dscan.laneNoDistance', { role: label, count: r.total })
            : t('travel.pilot.dscan.laneSummary', {
                role: label,
                count: r.total,
                nearest: formatKm(r.distancesKm[0]),
              });
        return (
          <div key={r.role} role="group" aria-label={summary} className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex w-28 shrink-0 items-center gap-1.5 truncate text-xs text-text-dim sm:w-40"
            >
              <span
                style={{ backgroundColor: ROLE_COLOUR[r.role] }}
                className="size-2.5 shrink-0 rounded-xs"
              />
              <span className="truncate">{label}</span>
              <span className="tabular-nums">{r.total}</span>
            </span>
            <span
              aria-hidden="true"
              className="relative h-6 min-w-0 flex-1 rounded-xs border border-line bg-panel-2"
            >
              {r.distancesKm.map((km, i) => {
                const { fraction, beyond } = laneOffset(km);
                return (
                  <span
                    key={i}
                    style={{
                      left: `${fraction * 100}%`,
                      backgroundColor: beyond ? 'transparent' : ROLE_COLOUR[r.role],
                      borderColor: ROLE_COLOUR[r.role],
                    }}
                    className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-solid"
                  />
                );
              })}
            </span>
          </div>
        );
      })}
      <div aria-hidden="true" className="flex gap-3 pt-1 text-[0.6875rem] text-text-dim">
        <span className="w-28 shrink-0 sm:w-40" />
        <span className="relative h-4 flex-1 tabular-nums">
          {AXIS_TICKS.map((tick) => (
            <span
              key={tick}
              style={{ left: `${(tick / DSCAN_AXIS_KM) * 100}%` }}
              className={cx(
                'absolute whitespace-nowrap',
                tick === 0 ? '' : tick === DSCAN_AXIS_KM ? '-translate-x-full' : '-translate-x-1/2'
              )}
            >
              {tick === DSCAN_AXIS_KM
                ? t('travel.pilot.dscan.lanesBeyond', { max: DSCAN_AXIS_KM })
                : tick}
            </span>
          ))}
        </span>
      </div>
      <p className="text-xs text-text-dim">{t('travel.pilot.dscan.laneNotes')}</p>
    </>
  );
}
