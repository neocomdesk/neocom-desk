import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
  eyebrowClassName,
} from '@/components/ui';
import {
  figureOpenerClassName,
  focusRingClassName,
  gripHitAreaClassName,
  interactiveClassName,
} from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import { SecurityStatus } from '@/components/SecurityStatus';
import type { OwnedStockPlacement } from '@/engine/industry/ownedStock';
import { placeKey, usePlaceDetails, type PlaceDetail, type PlaceRef } from '@/features/places';
import { useCurrentSystem, type JumpsCellValue } from '@/features/route/currentSystem';
import { renderJumpsCell } from '@/features/route/jumpsCell';
import { useJumpBasis } from '@/features/route/jumpBasis';
import { formatCount } from '@/lib/formatCount';
import type { OwnedStockDetection } from './ownedStockDetection';
import { stockWhereRows } from './stockWhereRows';

interface StockWhereProps {
  detection: OwnedStockDetection;
  typeID: number;
  materialName: string;
  trigger?: 'figure' | 'pin';
}

function placeRefOf(placement: OwnedStockPlacement): PlaceRef {
  return {
    locationId: placement.locationId,
    characterId: placement.characterId,
    kind:
      placement.locationType === 'station' || placement.locationType === 'solar_system'
        ? placement.locationType
        : 'structure',
  };
}

function jumpsCellOf(jumps: PlaceDetail['jumps']): JumpsCellValue {
  if (jumps === undefined) return { kind: 'loading' };
  if (jumps.kind === 'known') return { kind: 'value', count: jumps.jumps };
  return jumps.reason === 'noLocation' ? { kind: 'no-origin' } : { kind: 'unknown' };
}

export function StockWhere({
  detection,
  typeID,
  materialName,
  trigger = 'figure',
}: StockWhereProps) {
  const { t } = useTranslation();
  const placements = detection.scopedPlacementsFor(typeID);
  if (placements.length === 0) return null;
  const total = placements.reduce((sum, p) => sum + p.quantity, 0);
  const title = t('industry.stockWhere.title', { material: materialName });
  const pin = trigger === 'pin';
  const opener = (
    <PopoverTrigger asChild>
      <button
        type="button"
        onClick={(event) => event.stopPropagation()}
        className={
          pin
            ? cx(
                'relative inline-flex shrink-0 items-center rounded-xs p-0.5 text-text-dim hover:text-accent',
                gripHitAreaClassName,
                interactiveClassName,
                focusRingClassName
              )
            : `${figureOpenerClassName} ${gripHitAreaClassName} text-[0.6875rem] text-text-dim`
        }
      >
        <span className="sr-only">{title}, </span>
        {pin ? (
          <>
            <Icon.Location size={Icon.ICON_SIZE.sm} aria-hidden="true" />
            <span className="sr-only">{formatCount(total)}</span>
          </>
        ) : (
          formatCount(total)
        )}
      </button>
    </PopoverTrigger>
  );
  return (
    <Popover>
      {pin ? <Tooltip content={title}>{opener}</Tooltip> : opener}
      <PopoverContent
        aria-label={title}
        className="w-auto max-w-[min(30rem,calc(100vw-2rem))] p-2"
        align="end"
      >
        <StockWhereTable detection={detection} placements={placements} />
      </PopoverContent>
    </Popover>
  );
}

function StockWhereTable({
  detection,
  placements,
}: {
  detection: OwnedStockDetection;
  placements: readonly OwnedStockPlacement[];
}) {
  const { t } = useTranslation();
  const current = useCurrentSystem();
  const refs = useMemo(() => placements.map(placeRefOf), [placements]);
  const details = usePlaceDetails(refs, {
    scopeId: null,
    names: false,
    origin: { systemId: current.systemId, resolved: current.loaded },
    basis: useJumpBasis(),
  });
  const rows = useMemo(
    () =>
      stockWhereRows(placements, (held) => {
        const known = held.map((p) => details.get(placeKey(p))).find((d) => d?.systemId != null);
        const detail = known ?? details.get(placeKey(held[0]));
        return {
          label: detection.locationLabelFor(held[0]),
          systemId: detail?.systemId ?? null,
          security: detail?.security ?? null,
          jumps: jumpsCellOf(detail?.jumps),
        };
      }),
    [placements, details, detection]
  );
  return (
    <div className="flex flex-col gap-2">
      <table className="text-xs tabular-nums">
        <thead>
          <tr className={`text-left ${eyebrowClassName}`}>
            <th className="pr-3">{t('industry.stockWhere.jumps')}</th>
            <th className="pr-3">{t('industry.stockWhere.security')}</th>
            <th className="pr-3">{t('industry.stockWhere.location')}</th>
            <th className="text-right">{t('industry.stockWhere.quantity')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.locationId}>
              <td className="pr-3">
                {renderJumpsCell(row.jumps, t, 'jumpRange.distanceUnavailable', row.systemId)}
              </td>
              <td className="pr-3">
                {row.security === null ? '—' : <SecurityStatus security={row.security} />}
              </td>
              <td className="pr-3">{row.label}</td>
              <td className="text-right">{formatCount(row.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {detection.lowerBound && (
        <p className="text-[0.6875rem] text-warning">{t('industry.stockWhere.incomplete')}</p>
      )}
    </div>
  );
}
