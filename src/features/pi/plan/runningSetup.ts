import type { CharacterPlanetDetail } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import type { SupplyTransfer } from '@/engine/pi/committedSupply';
import { ownSupply, perDay, supplyColony } from '../ownSupply';
import type { BuiltRow } from '../planAdvice/base';
import { currentProductTypeIds } from '../stopTierModel';

type UnitsByPlanet = Map<number, Map<number, number>>;

export interface RunningSetup {
  todayPerDay: UnitsByPlanet;
  restartedPerDay: UnitsByPlanet;
  transfers: SupplyTransfer[];
  makes: ReadonlyMap<number, ReadonlySet<number>>;
}

export function runningSetup(
  rows: readonly BuiltRow[],
  details: ReadonlyMap<number, CharacterPlanetDetail>,
  pi: PiData,
  nowMs: number
): RunningSetup {
  const colonies = rows.map((row) => supplyColony(row, details.get(row.planetId), pi));
  const running = ownSupply(colonies, 'restarted', pi, nowMs);
  return {
    todayPerDay: perDay(ownSupply(colonies, 'today', pi, nowMs).left),
    restartedPerDay: perDay(running.left),
    transfers: running.transfers,
    makes: new Map(
      colonies.map(({ planetId, advice }) => [
        planetId,
        new Set([
          ...currentProductTypeIds(advice, pi),
          ...advice.extractors.flatMap((e) => (e.productTypeId === null ? [] : [e.productTypeId])),
        ]),
      ])
    ),
  };
}

export function planetsMaking(typeId: number, makes: RunningSetup['makes']): number[] {
  return [...makes].flatMap(([planetId, products]) => (products.has(typeId) ? [planetId] : []));
}
