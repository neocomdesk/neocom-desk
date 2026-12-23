import type { PlanetPin } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { piTier } from '@/engine/pi/chain';
import { groupFactoryPins } from '@/engine/pi/colonyPins';
import { factoryBalance } from '@/engine/pi/factoryBalance';
import { productBySchematicId } from '@/engine/pi/productMap';
import { colonyExportablePerHour } from '../factoryBalanceModel';
import { workingPins } from '../feedableColony';

export function runningProducts(
  pins: readonly PlanetPin[],
  pi: PiData
): { typeId: number; count: number }[] {
  const products = productBySchematicId(pi);
  return groupFactoryPins(pins).flatMap(({ schematicId, count }) => {
    const typeId = schematicId === undefined ? undefined : products.get(schematicId);
    return typeId === undefined ? [] : [{ typeId, count }];
  });
}

export function finalProducts(pins: readonly PlanetPin[], pi: PiData): number[] {
  const running = runningProducts(workingPins(pins, pi), pi);
  const balance = factoryBalance(
    {
      running: running.map(({ typeId, count }) => ({ typeId, pins: count })),
      extractedPerHour: new Map(),
    },
    pi
  );
  const surplus = [...colonyExportablePerHour(balance, pi)];
  if (surplus.length > 0) {
    return surplus
      .sort(([a, aUnits], [b, bUnits]) => piTier(a, pi) - piTier(b, pi) || bUnits - aUnits || a - b)
      .map(([typeId]) => typeId);
  }
  const extracted = [
    ...new Set(pins.flatMap((pin) => pin.extractor_details?.product_type_id ?? [])),
  ];
  return extracted.length > 0 ? extracted : runningProducts(pins, pi).map(({ typeId }) => typeId);
}

export function leadProduct(typeIds: readonly number[], pi: PiData): number | null {
  if (typeIds.length === 0) return null;
  return typeIds.reduce((best, typeId) => (piTier(typeId, pi) > piTier(best, pi) ? typeId : best));
}
