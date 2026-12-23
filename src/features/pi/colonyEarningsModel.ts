import type { PiData } from '@/sde/types';
import { colonyEarnings, type ColonyEarnings } from '@/engine/pi/colonyEarnings';
import type { BuiltColonyAdvice } from './systemPlanetModel';
import {
  colonyFactoryBalance,
  colonyLocalDrawPerHour,
  colonyOutputPerHour,
  netAgainstDraw,
} from './factoryBalanceModel';

export interface ColonyEarningsPrices {
  prices: Readonly<Record<number, number>>;
  revenuePrices?: Readonly<Record<number, number>>;
  taxRate: number;
  salesTaxPct: number;
}

export function saleableOutputPerHour(colony: BuiltColonyAdvice, pi: PiData): Map<number, number> {
  if (colony.extractors.length > 0 && colony.extractedPerHour.length === 0) {
    return new Map();
  }

  const balance = colonyFactoryBalance(colony, pi);

  const produced = new Map<number, number>(
    colony.extractedPerHour.map((line) => [line.typeId, line.unitsPerHour])
  );
  for (const [typeId, unitsPerHour] of colonyOutputPerHour(balance, pi)) {
    produced.set(typeId, (produced.get(typeId) ?? 0) + unitsPerHour);
  }

  const consumedLocally = colonyLocalDrawPerHour(balance, pi);

  return netAgainstDraw(produced, consumedLocally);
}

export function builtColonyEarnings(
  colony: BuiltColonyAdvice,
  pi: PiData,
  priceOpts: ColonyEarningsPrices
): ColonyEarnings {
  const saleable = saleableOutputPerHour(colony, pi);
  return colonyEarnings({ saleableOutputPerHour: saleable, ...priceOpts }, pi);
}
