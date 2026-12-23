import type { PiData } from '@/sde/types';
import { committedSupply, type SupplyTransfer } from '@/engine/pi/committedSupply';
import { HOURS_PER_DAY } from '@/engine/pi/planAdvice';
import { saleableOutputPerHour } from '../colonyEarningsModel';
import { importDrawPerHour, type ColonyDetails } from '../planAdvice/factoryRoom';
import type { BuiltRow } from '../planAdvice/base';
import { withWorkingFactories } from '../feedableColony';
import { currentProductTypeIds } from '../stopTierModel';
import type { BuiltColonyAdvice } from '../systemPlanetModel';

type UnitsByPlanet = Map<number, Map<number, number>>;

export interface RunningSetup {
  todayPerDay: UnitsByPlanet;
  restartedPerDay: UnitsByPlanet;
  transfers: SupplyTransfer[];
  makes: ReadonlyMap<number, ReadonlySet<number>>;
}

export function restarted(colony: BuiltColonyAdvice): BuiltColonyAdvice {
  if (colony.stoppedExtraction === null) return colony;
  const perHour = new Map<number, number>();
  for (const { productTypeId, ratePerHour } of colony.extractors) {
    if (productTypeId === null || ratePerHour === null) continue;
    perHour.set(productTypeId, (perHour.get(productTypeId) ?? 0) + ratePerHour);
  }
  return {
    ...colony,
    extractedPerHour: [...perHour].map(([typeId, unitsPerHour]) => ({ typeId, unitsPerHour })),
    stoppedExtraction: null,
  };
}

function netOutput(
  built: readonly BuiltRow[],
  details: ColonyDetails,
  adviceOf: (row: BuiltRow) => BuiltColonyAdvice,
  pi: PiData
): { perDay: UnitsByPlanet; transfers: SupplyTransfer[] } {
  const exportablePerHour = new Map(
    built.map((row) => [row.planetId, saleableOutputPerHour(adviceOf(row), pi)])
  );
  const working = [...exportablePerHour].flatMap(([id, units]) => (units.size > 0 ? [id] : []));
  const { left, transfers } = committedSupply({
    exportablePerHour,
    drawPerHour: importDrawPerHour(working, details, pi),
    systemOf: new Map(built.map((row) => [row.planetId, row.systemId])),
  });
  const perDay = new Map(
    [...left].map(([planetId, units]) => [
      planetId,
      new Map([...units].map(([typeId, perHour]) => [typeId, perHour * HOURS_PER_DAY])),
    ])
  );
  return { perDay, transfers };
}

export function runningSetup(
  rows: readonly BuiltRow[],
  details: ColonyDetails,
  pi: PiData
): RunningSetup {
  const built = rows.map((row) => ({
    ...row,
    advice: withWorkingFactories(row.advice, details.get(row.planetId)?.pins ?? [], pi),
  }));
  const today = netOutput(built, details, (row) => row.advice, pi);
  const running = netOutput(built, details, (row) => restarted(row.advice), pi);
  return {
    todayPerDay: today.perDay,
    restartedPerDay: running.perDay,
    transfers: running.transfers,
    makes: new Map(
      built.map((row) => [
        row.planetId,
        new Set([
          ...currentProductTypeIds(row.advice, pi),
          ...row.advice.extractors.flatMap((e) =>
            e.productTypeId === null ? [] : [e.productTypeId]
          ),
        ]),
      ])
    ),
  };
}

export function madePerDay(output: ReadonlyMap<number, ReadonlyMap<number, number>>, type: number) {
  let total = 0;
  for (const units of output.values()) total += units.get(type) ?? 0;
  return total;
}
