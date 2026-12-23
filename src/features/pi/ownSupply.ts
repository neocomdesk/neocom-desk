import type { CharacterPlanetDetail, PlanetPin } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { extractorState } from '@/engine/pi/colonyStatus';
import { committedSupply, type CommittedSupply } from '@/engine/pi/committedSupply';
import { importedInputs } from '@/engine/pi/importedInputs';
import { HOURS_PER_DAY } from '@/engine/pi/planAdvice';
import { saleableOutputPerHour } from './colonyEarningsModel';
import { withWorkingFactories, workingPins } from './feedableColony';
import { currentProductTypeIds } from './stopTierModel';
import type { BuiltColonyAdvice } from './systemPlanetModel';

export interface SupplyColony {
  planetId: number;
  systemId: number;
  advice: BuiltColonyAdvice;
  importsPerHour: ReadonlyMap<number, number>;
}

export function supplyColony(
  colony: { planetId: number; systemId: number; advice: BuiltColonyAdvice },
  detail: CharacterPlanetDetail | undefined,
  pi: PiData
): SupplyColony {
  const pins = detail?.pins ?? [];
  return {
    planetId: colony.planetId,
    systemId: colony.systemId,
    advice: withWorkingFactories(colony.advice, pins, pi),
    importsPerHour: importsPerHour(pins, pi),
  };
}

function importsPerHour(pins: readonly PlanetPin[], pi: PiData): Map<number, number> {
  return new Map(
    importedInputs(workingPins(pins, pi), pi).map((line) => [
      line.typeId,
      line.unitsPerDay / HOURS_PER_DAY,
    ])
  );
}

function restarted(colony: BuiltColonyAdvice): BuiltColonyAdvice {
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

export function stoppedRaws(colony: BuiltColonyAdvice, nowMs: number): Set<number> {
  const running = new Set(colony.extractedPerHour.map((line) => line.typeId));
  return new Set(
    colony.extractors.flatMap(({ productTypeId, expiryMs }) =>
      productTypeId !== null &&
      !running.has(productTypeId) &&
      expiryMs !== null &&
      extractorState(expiryMs, nowMs) === 'expired'
        ? [productTypeId]
        : []
    )
  );
}

export function haltedTypes(colony: BuiltColonyAdvice, pi: PiData, nowMs: number): Set<number> {
  const idle = stoppedRaws(colony, nowMs);
  return new Set([
    ...idle,
    ...currentProductTypeIds(colony, pi).filter((typeId) => {
      const { inputs } = pi.schematics[String(typeId)];
      return inputs.length === 1 && idle.has(inputs[0].typeID);
    }),
  ]);
}

export function ownSupply(
  colonies: readonly SupplyColony[],
  when: 'today' | 'restarted',
  pi: PiData,
  nowMs: number
): CommittedSupply {
  const outputOf = ({ advice }: SupplyColony) => {
    if (when === 'restarted') return saleableOutputPerHour(restarted(advice), pi);
    const halted = haltedTypes(advice, pi, nowMs);
    return new Map(
      [...saleableOutputPerHour(advice, pi)].filter(([typeId]) => !halted.has(typeId))
    );
  };
  const exportablePerHour = new Map(colonies.map((each) => [each.planetId, outputOf(each)]));
  const working = colonies.filter(({ planetId }) => exportablePerHour.get(planetId)!.size > 0);
  return committedSupply({
    exportablePerHour,
    drawPerHour: new Map(working.map((each) => [each.planetId, each.importsPerHour])),
    systemOf: new Map(colonies.map((each) => [each.planetId, each.systemId])),
  });
}

export function perDay(left: CommittedSupply['left']): Map<number, Map<number, number>> {
  return new Map(
    [...left].map(([planetId, units]) => [
      planetId,
      new Map([...units].map(([typeId, perHour]) => [typeId, perHour * HOURS_PER_DAY])),
    ])
  );
}

export function madePerDay(
  output: ReadonlyMap<number, ReadonlyMap<number, number>>,
  typeId: number
): number {
  let total = 0;
  for (const units of output.values()) total += units.get(typeId) ?? 0;
  return total;
}

export function suppliedTo(planetId: number, { left, transfers }: CommittedSupply) {
  const units = new Map<number, number>();
  const add = (typeId: number, perHour: number) =>
    units.set(typeId, (units.get(typeId) ?? 0) + perHour);
  for (const each of transfers) if (each.to === planetId) add(each.typeId, each.unitsPerHour);
  for (const [from, own] of left)
    if (from !== planetId) for (const [typeId, perHour] of own) add(typeId, perHour);
  return units;
}
