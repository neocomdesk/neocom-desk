import { totalVolume, type MaterialVolumeLine } from './materialVolume';
import type { MaterialCostLine } from './types';

export interface HaulingRate {
  iskPerM3: number;
  includeProduct: boolean;
  volumeFor: (typeID: number) => number | null;
}

export interface HaulingCost {
  rate: HaulingRate;
  volume: number;
  product: number;
  total: number;
  anyUnknown: boolean;
}

type HauledLine = Pick<MaterialCostLine, 'typeID' | 'remainingQuantity' | 'acquisitionTier'>;

export function haulingCost(
  rate: HaulingRate,
  bought: readonly HauledLine[],
  products: readonly MaterialVolumeLine[] = []
): HaulingCost {
  const materials = totalVolume(
    bought
      .filter((line) => line.remainingQuantity > 0 && !line.acquisitionTier)
      .map((line) => ({ typeID: line.typeID, quantity: line.remainingQuantity })),
    rate.volumeFor
  );
  const product = totalVolume(rate.includeProduct ? products : [], rate.volumeFor);
  const volume = materials.volume + product.volume;
  return {
    rate,
    volume,
    product: product.volume * rate.iskPerM3,
    total: volume * rate.iskPerM3,
    anyUnknown: materials.anyUnknown || product.anyUnknown,
  };
}

export function unitHauling(rate: HaulingRate | undefined, typeID: number): number {
  return rate ? (rate.volumeFor(typeID) ?? 0) * rate.iskPerM3 : 0;
}
