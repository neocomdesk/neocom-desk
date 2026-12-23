import type { PiData } from '@/sde/types';
import type { NetworkColony } from '@/engine/pi/network';
import { colonyExportablePerHour, colonyFactoryBalance, surplusLoad } from './factoryBalanceModel';
import type { PlanetAdvice } from './systemPlanetModel';

export interface NetworkModelInput {
  advice: readonly PlanetAdvice[];
  pi: PiData;
  taxRateByPlanet?: ReadonlyMap<number, number>;
}

export function networkColonies(input: NetworkModelInput): NetworkColony[] {
  const colonies: NetworkColony[] = [];
  for (const entry of input.advice) {
    if (entry.kind !== 'built') continue;
    const { colony } = entry;
    if (!colony.detailLoaded) continue;

    const balance = colonyFactoryBalance(colony, input.pi);
    const freed = surplusLoad(balance, input.pi);
    if (colony.linkCount > 0 && colony.pinLoad.linkLoad === null) continue;

    const taxRate = input.taxRateByPlanet?.get(entry.planetId);
    colonies.push({
      planetId: entry.planetId,
      exportablePerHour: colonyExportablePerHour(balance, input.pi),
      spare: {
        cpu: Math.max(0, colony.budget.cpu - colony.pinLoad.load.cpu) + freed.cpu,
        powergrid:
          Math.max(0, colony.budget.powergrid - colony.pinLoad.load.powergrid) + freed.powergrid,
      },
      newLinkCost: colony.pinLoad.newLinkLoad,
      ...(taxRate === undefined ? {} : { taxRate }),
    });
  }
  return colonies;
}
