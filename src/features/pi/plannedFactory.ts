import type { PiData } from '@/sde/types';
import { HOURS_PER_DAY } from '@/engine/pi/planAdvice';
import type { NetworkColony } from '@/engine/pi/network';
import { spareCapacity } from '@/engine/pi/pinBudget';
import type { PinLoad } from '@/engine/pi/types';
import { createLocalSetting } from '@/lib/useLocalSetting';
import { colonyWins } from './planAdvice/analyseColony';
import { adviceBase, winsInput, type AdviceBase, type BuiltRow } from './planAdvice/base';
import { factoryRoom, roomOpportunities, uncommittedColonies } from './planAdvice/factoryRoom';
import type { PlanAdviceInput } from './planAdvice/types';
import { parsePlanTicks } from './planTicksPref';
import { currentProductTypeIds } from './stopTierModel';

export interface FactoryOffer {
  planetId: number;
  productTypeId: number;
  factories: number;
  gainPerDay: number | null;
  unitsPerDay: number;
  inputs: { typeId: number; unitsPerDay: number; fromPlanetId: number | null }[];
}

const EPSILON = 1e-9;

const known = new WeakMap<PlanAdviceInput, FactoryOffer[]>();

export function factoryOffers(input: PlanAdviceInput): FactoryOffer[] {
  let offers = known.get(input);
  if (!offers) {
    const base = adviceBase(input);
    offers =
      Object.keys(base.books.prices).length === 0
        ? unpricedOffers(input, base)
        : pricedOffers(input, base);
    known.set(input, offers);
  }
  return offers;
}

export function offerLimit(input: PlanAdviceInput, offer: FactoryOffer): 'room' | 'supply' {
  const { pi, details } = input.snapshot;
  const { built, books } = adviceBase(input);
  const colony = uncommittedColonies(built, details, books, pi).find(
    (each) => each.planetId === offer.planetId
  );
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

function roomFor(colony: NetworkColony, pi: PiData, taken: PinLoad = { cpu: 0, powergrid: 0 }) {
  return spareCapacity(taken, colony.spare, pi.infrastructure, {
    ...(colony.newLinkCost ? { newLinkCost: colony.newLinkCost } : {}),
  });
}

function pricedOffers(input: PlanAdviceInput, base: AdviceBase): FactoryOffer[] {
  const { pi, details } = input.snapshot;
  const { built, books } = base;
  const opportunities = roomOpportunities(built, details, books, pi);
  const wins = factoryRoom(built, details, books, pi);
  return built.flatMap((row) => {
    const factoryWins = wins.get(row.planetId);
    if (!factoryWins) return [];
    const { quickWins } = colonyWins({ ...winsInput(input, base, row), factoryWins });
    const kept = new Set(quickWins.map((win) => win.id));
    const products = new Set(
      factoryWins.flatMap((win) =>
        kept.has(win.id) && win.detail.kind === 'spare-room' && win.detail.what === 'factories'
          ? [win.detail.productTypeId]
          : []
      )
    );
    return opportunities.get(row.planetId)!.flatMap((opportunity): FactoryOffer[] =>
      products.has(opportunity.typeId)
        ? [
            {
              planetId: row.planetId,
              productTypeId: opportunity.typeId,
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

function unpricedOffers(input: PlanAdviceInput, base: AdviceBase): FactoryOffer[] {
  const { pi, details } = input.snapshot;
  const colonies = uncommittedColonies(base.built, details, base.books, pi);
  const colonyOf = new Map(colonies.map((colony) => [colony.planetId, colony]));
  const left = new Map(
    colonies.map((colony) => [colony.planetId, new Map(colony.exportablePerHour)])
  );
  const offers: FactoryOffer[] = [];
  for (const row of base.built) {
    const colony = colonyOf.get(row.planetId);
    if (!colony) continue;
    const near = base.built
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
      factories,
      gainPerDay: null,
      unitsPerDay: schematic.quantity * perHour * factories * HOURS_PER_DAY,
      inputs,
    };
  }
  return null;
}

export function plannedFactoryId(
  characterId: number,
  planetId: number,
  productTypeId: number
): string {
  return `${characterId}:${planetId}:${productTypeId}`;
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
