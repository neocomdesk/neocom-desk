import type { PiData } from '@/sde/types';
import { HOURS_PER_DAY } from '@/engine/pi/planAdvice';
import type { NetworkColony } from '@/engine/pi/network';
import { spareCapacity } from '@/engine/pi/pinBudget';
import type { PinLoad } from '@/engine/pi/types';
import { createLocalSetting } from '@/lib/useLocalSetting';
import { colonyKey, type ColonyScope } from './colonyOwners';
import { planWins } from './planAdvice/analyseColony';
import { adviceBase, oncePerInput, type BuiltRow } from './planAdvice/base';
import { factoryRoom } from './planAdvice/factoryRoom';
import type { PlanAdviceInput } from './planAdvice/types';
import { parsePlanTicks } from './planTicksPref';
import { currentProductTypeIds } from './stopTierModel';

export interface FactoryOffer {
  planetId: number;
  productTypeId: number;
  existing: number;
  factories: number;
  gainPerDay: number | null;
  unitsPerDay: number;
  inputs: { typeId: number; unitsPerDay: number; fromPlanetId: number | null }[];
}

const EPSILON = 1e-9;

export const factoryOffers = oncePerInput((input): FactoryOffer[] =>
  Object.keys(adviceBase(input).books.prices).length === 0
    ? unpricedOffers(input)
    : pricedOffers(input)
);

export function offerLimit(input: PlanAdviceInput, offer: FactoryOffer): 'room' | 'supply' {
  const { pi } = input.snapshot;
  const colony = factoryRoom(input).colonies.find((each) => each.planetId === offer.planetId);
  if (!colony) return 'room';
  const facilityOf = (typeId: number) => pi.schematics[String(typeId)].facility;
  const taken = { cpu: 0, powergrid: 0 };
  for (const other of factoryOffers(input)) {
    if (other.planetId !== offer.planetId || other.productTypeId === offer.productTypeId) continue;
    const pin = pi.infrastructure.pins[facilityOf(other.productTypeId)];
    taken.cpu += other.factories * ((pin?.cpu ?? 0) + (colony.newLinkCost?.cpu ?? 0));
    taken.powergrid +=
      other.factories * ((pin?.powergrid ?? 0) + (colony.newLinkCost?.powergrid ?? 0));
  }
  const room = roomFor(colony, pi, taken)[facilityOf(offer.productTypeId)];
  return room > offer.factories ? 'supply' : 'room';
}

function factoriesNow({ advice }: BuiltRow, typeId: number, pi: PiData): number {
  const { schematicId } = pi.schematics[String(typeId)];
  return advice.production.find((line) => line.schematicId === schematicId)?.count ?? 0;
}

function roomFor(colony: NetworkColony, pi: PiData, taken: PinLoad = { cpu: 0, powergrid: 0 }) {
  return spareCapacity(taken, colony.spare, pi.infrastructure, {
    ...(colony.newLinkCost ? { newLinkCost: colony.newLinkCost } : {}),
  });
}

function pricedOffers(input: PlanAdviceInput): FactoryOffer[] {
  const { opportunities } = factoryRoom(input);
  const wins = planWins(input);
  return adviceBase(input).built.flatMap((row) => {
    const kept = new Set(
      wins
        .get(row.planetId)!
        .quickWins.flatMap(({ detail }) =>
          detail.kind === 'spare-room' && detail.what === 'factories' && detail.source === 'network'
            ? [detail.productTypeId]
            : []
        )
    );
    return (opportunities.get(row.planetId) ?? []).flatMap((opportunity): FactoryOffer[] =>
      kept.has(opportunity.typeId)
        ? [
            {
              planetId: row.planetId,
              productTypeId: opportunity.typeId,
              existing: factoriesNow(row, opportunity.typeId, input.snapshot.pi),
              factories: opportunity.factories,
              gainPerDay: opportunity.marginPerHour * HOURS_PER_DAY,
              unitsPerDay: opportunity.unitsPerHour * HOURS_PER_DAY,
              inputs: opportunity.inputs.map((line) => ({
                typeId: line.typeId,
                unitsPerDay: line.unitsPerHour * HOURS_PER_DAY,
                fromPlanetId: line.fromPlanetId,
              })),
            },
          ]
        : []
    );
  });
}

function unpricedOffers(input: PlanAdviceInput): FactoryOffer[] {
  const { pi } = input.snapshot;
  const { built } = adviceBase(input);
  const { colonies } = factoryRoom(input);
  const colonyOf = new Map(colonies.map((colony) => [colony.planetId, colony]));
  const left = new Map(
    colonies.map((colony) => [colony.planetId, new Map(colony.exportablePerHour)])
  );
  const offers: FactoryOffer[] = [];
  for (const row of built) {
    const colony = colonyOf.get(row.planetId);
    if (!colony) continue;
    const near = built
      .filter((other) => other.systemId === row.systemId && left.has(other.planetId))
      .map((other) => other.planetId)
      .sort((a, b) => Number(b === row.planetId) - Number(a === row.planetId) || a - b);
    const offer = moreOfTheSame(row, colony, near, left, pi);
    if (offer) offers.push(offer);
  }
  return offers;
}

function moreOfTheSame(
  row: BuiltRow,
  colony: NetworkColony,
  near: readonly number[],
  left: Map<number, Map<number, number>>,
  pi: PiData
): FactoryOffer | null {
  const room = roomFor(colony, pi);
  const supply = (planetId: number, typeId: number) => left.get(planetId)?.get(typeId) ?? 0;
  for (const productTypeId of new Set(currentProductTypeIds(row.advice, pi))) {
    const schematic = pi.schematics[String(productTypeId)];
    if (schematic.facility === 'basic') continue;
    const ownsEveryInput = near.some((planetId) =>
      schematic.inputs.every((line) => supply(planetId, line.typeID) > EPSILON)
    );
    if (ownsEveryInput) continue;
    const perHour = 3600 / schematic.cycleTime;
    const factories = Math.min(
      room[schematic.facility],
      ...schematic.inputs.map((line) =>
        Math.floor(
          near.reduce((sum, planetId) => sum + supply(planetId, line.typeID), 0) /
            (line.quantity * perHour) +
            EPSILON
        )
      )
    );
    if (factories < 1) continue;
    const inputs: FactoryOffer['inputs'] = [];
    for (const line of schematic.inputs) {
      let wanted = line.quantity * perHour * factories;
      for (const planetId of near) {
        const drawn = Math.min(wanted, supply(planetId, line.typeID));
        if (drawn <= EPSILON) continue;
        left.get(planetId)!.set(line.typeID, supply(planetId, line.typeID) - drawn);
        wanted -= drawn;
        inputs.push({
          typeId: line.typeID,
          unitsPerDay: drawn * HOURS_PER_DAY,
          fromPlanetId: planetId,
        });
      }
    }
    return {
      planetId: row.planetId,
      productTypeId,
      existing: factoriesNow(row, productTypeId, pi),
      factories,
      gainPerDay: null,
      unitsPerDay: schematic.quantity * perHour * factories * HOURS_PER_DAY,
      inputs,
    };
  }
  return null;
}

const factoryId = (colony: string, productTypeId: number, existing: number): string =>
  `${colony}:${productTypeId}:${existing}`;

export function plannedFactoryId(
  characterId: number,
  planetId: number,
  productTypeId: number,
  existing: number
): string {
  return factoryId(colonyKey(characterId, planetId), productTypeId, existing);
}

export const offerId = (scope: ColonyScope, offer: FactoryOffer): string =>
  factoryId(scope.keyOf(offer.planetId), offer.productTypeId, offer.existing);

export function plannedOffers(
  offers: readonly FactoryOffer[],
  scope: ColonyScope,
  plannedIds: readonly string[]
): FactoryOffer[] {
  return offers.filter((offer) => plannedIds.includes(offerId(scope, offer)));
}

export function waitingOn(
  { planetId, inputs }: Pick<FactoryOffer, 'planetId' | 'inputs'>,
  stopped: ReadonlySet<number>
): number[] {
  const needed = new Set([planetId, ...inputs.flatMap((line) => line.fromPlanetId ?? [])]);
  return [...needed].filter((id) => stopped.has(id));
}

export const PI_PLANNED_FACTORIES_KEY = 'piPlannedFactories';

export const usePlannedFactories = createLocalSetting<string[]>({
  key: PI_PLANNED_FACTORIES_KEY,
  defaultValue: [],
  parse: parsePlanTicks,
});

export function togglePlanned(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((each) => each !== id) : [...ids, id];
}
