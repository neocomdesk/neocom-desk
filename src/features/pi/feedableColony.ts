import { isP0 } from '@/engine/pi/chain';
import type { PlanetPin } from '@/esi/endpoints';
import { factorySchematicId, groupFactoryPins, pinRole } from '@/engine/pi/colonyPins';
import { rawById } from '@/engine/pi/rawIndex';
import { productBySchematicId } from '@/engine/pi/productMap';
import type { PiData } from '@/sde/types';
import type { BuiltColonyAdvice } from './systemPlanetModel';

export function workingPins(pins: readonly PlanetPin[], pi: PiData): PlanetPin[] {
  const extracted = new Set(pins.map((pin) => pin.extractor_details?.product_type_id));
  const starved = new Set(
    Object.values(pi.schematics)
      .filter((schematic) =>
        schematic.inputs.some(({ typeID }) => rawById(pi).has(typeID) && !extracted.has(typeID))
      )
      .map((schematic) => schematic.schematicId)
  );
  return pins.filter(
    (pin) => pinRole(pin) !== 'factory' || !starved.has(factorySchematicId(pin) ?? -1)
  );
}

export function withWorkingFactories(
  colony: BuiltColonyAdvice,
  pins: readonly PlanetPin[],
  pi: PiData
): BuiltColonyAdvice {
  return { ...colony, production: groupFactoryPins(workingPins(pins, pi)) };
}

export function feedableColony(colony: BuiltColonyAdvice, pi: PiData): BuiltColonyAdvice {
  const products = productBySchematicId(pi);
  const productOf = (group: BuiltColonyAdvice['production'][number]) =>
    group.schematicId === undefined ? undefined : products.get(group.schematicId);
  const raw = new Set([
    ...colony.extractedPerHour.map((line) => line.typeId),
    ...colony.extractors.flatMap((each) =>
      each.ratePerHour === null && each.productTypeId !== null ? [each.productTypeId] : []
    ),
  ]);
  const builtHere = new Set(colony.production.map(productOf));
  let production = colony.production;
  for (;;) {
    const running = new Set(production.map(productOf));
    const fed = production.filter((group) => {
      const inputs = pi.schematics[String(productOf(group))]?.inputs ?? [];
      return inputs.every(({ typeID }) =>
        isP0(typeID, pi) ? raw.has(typeID) : !builtHere.has(typeID) || running.has(typeID)
      );
    });
    if (fed.length === production.length) return { ...colony, production: fed };
    production = fed;
  }
}

export function importDrawOf(colony: BuiltColonyAdvice, pi: PiData): Map<number, number> {
  const products = productBySchematicId(pi);
  const lines = colony.production.flatMap(({ schematicId, count }) => {
    const typeId = schematicId === undefined ? undefined : products.get(schematicId);
    return typeId === undefined ? [] : [{ typeId, count }];
  });
  const local = new Set([
    ...lines.map(({ typeId }) => typeId),
    ...colony.extractedPerHour.map(({ typeId }) => typeId),
  ]);
  const draw = new Map<number, number>();
  for (const { typeId, count } of lines) {
    const { inputs, cycleTime } = pi.schematics[String(typeId)];
    for (const { typeID, quantity } of inputs) {
      if (local.has(typeID) || isP0(typeID, pi)) continue;
      draw.set(typeID, (draw.get(typeID) ?? 0) + (count * quantity * 3_600) / cycleTime);
    }
  }
  return draw;
}
