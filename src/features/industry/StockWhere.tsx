import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Popover, PopoverContent, PopoverTrigger, eyebrowClassName } from '@/components/ui';
import { figureOpenerClassName } from '@/components/ui/controlStyles';
import { SecurityStatus } from '@/components/SecurityStatus';
import type { OwnedStockPlacement } from '@/engine/industry/ownedStock';
import { loadStationSystemId } from '@/features/character/stations';
import { loadStructureSystemId } from '@/features/character/structures';
import { loadSystemNameAndSecurity } from '@/features/character/systemSecurity';
import { jumpsCellAt, useCurrentSystem, useJumpDistances } from '@/features/route/currentSystem';
import { useJumpBasis } from '@/features/route/jumpBasis';
import { formatCount } from '@/lib/formatCount';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { OwnedStockDetection } from './ownedStockDetection';
import { stockWhereRows } from './stockWhere';

interface StockWhereProps {
  detection: OwnedStockDetection;
  typeID: number;
  materialName: string;
}

interface SystemFacts {
  systemOfLocation: ReadonlyMap<number, number | null>;
  security: ReadonlyMap<number, number | null>;
}

async function systemIdOf(placement: OwnedStockPlacement): Promise<number | null> {
  try {
    if (placement.locationType === 'solar_system') return placement.locationId;
    if (placement.locationType === 'station')
      return await loadStationSystemId(placement.locationId);
    return await loadStructureSystemId(placement.characterId, placement.locationId);
  } catch {
    return null;
  }
}

async function loadSystemFacts(placements: readonly OwnedStockPlacement[]): Promise<SystemFacts> {
  const systemOfLocation = new Map<number, number | null>();
  await Promise.all(
    placements.map(async (placement) => {
      if (!systemOfLocation.has(placement.locationId)) {
        systemOfLocation.set(placement.locationId, null);
        systemOfLocation.set(placement.locationId, await systemIdOf(placement));
      }
    })
  );
  const security = new Map<number, number | null>();
  await Promise.all(
    [...new Set(systemOfLocation.values())].map(async (systemId) => {
      if (systemId === null) return;
      security.set(systemId, (await loadSystemNameAndSecurity(systemId)).security);
    })
  );
  return { systemOfLocation, security };
}

export function StockWhere({ detection, typeID, materialName }: StockWhereProps) {
  const { t } = useTranslation();
  const placements = detection.scopedPlacementsFor(typeID);
  if (placements.length === 0) return null;
  const total = placements.reduce((sum, p) => sum + p.quantity, 0);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(event) => event.stopPropagation()}
          className={`${figureOpenerClassName} text-[0.6875rem] text-text-dim`}
        >
          <span className="sr-only">
            {t('industry.stockWhere.open', { material: materialName })}{' '}
          </span>
          {t('industry.stockWhere.found', { quantity: formatCount(total) })}
        </button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={t('industry.stockWhere.title', { material: materialName })}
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
  const distances = useJumpDistances(useCurrentSystem(), useJumpBasis());
  const key = placements.map((p) => `${p.characterId}:${p.locationType}:${p.locationId}`).join('|');
  const loader = useCallback(() => loadSystemFacts(placements), [placements]);
  const facts = useKeyedLoad(key, loader);
  const rows = useMemo(
    () =>
      stockWhereRows(
        placements,
        (placement) => ({
          label: detection.locationLabelFor(placement),
          systemId:
            facts.status === 'ready'
              ? (facts.data.systemOfLocation.get(placement.locationId) ?? null)
              : null,
        }),
        (systemId) => {
          const cell = jumpsCellAt(distances, systemId);
          return cell.kind === 'value' ? cell.count : null;
        }
      ),
    [placements, detection, facts, distances]
  );
  return (
    <div className="flex flex-col gap-2">
      <table className="text-xs tabular-nums">
        <thead>
          <tr className={`text-left ${eyebrowClassName}`}>
            <th className="pr-3 ">{t('industry.stockWhere.jumps')}</th>
            <th className="pr-3 ">{t('industry.stockWhere.security')}</th>
            <th className="pr-3 ">{t('industry.stockWhere.location')}</th>
            <th className="text-right ">{t('industry.stockWhere.quantity')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const security =
              row.systemId === null || facts.status !== 'ready'
                ? null
                : (facts.data.security.get(row.systemId) ?? null);
            return (
              <tr key={row.locationId}>
                <td className="pr-3">{row.jumps ?? '—'}</td>
                <td className="pr-3">
                  {security === null ? '—' : <SecurityStatus security={security} />}
                </td>
                <td className="pr-3">{row.label}</td>
                <td className="text-right">{formatCount(row.quantity)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {detection.lowerBound && (
        <p className="text-[0.6875rem] text-warning">{t('industry.stockWhere.incomplete')}</p>
      )}
    </div>
  );
}
