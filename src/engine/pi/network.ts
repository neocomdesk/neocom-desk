import type { PiData, PiInfrastructure, PiPinKind } from '@/sde/types';
import { piTier } from './chain';
import { colonyEarnings, inputCosts } from './colonyEarnings';
import { spareCapacity } from './pinBudget';
import type { PinLoad, PiTier } from './types';

const SECONDS_PER_HOUR = 3_600;

const EPSILON = 1e-9;
const TIED_ISK = 1e-6;

export interface NetworkColony {
  planetId: number;
  exportablePerHour: ReadonlyMap<number, number>;
  spare: PinLoad;
  newLinkCost: PinLoad | null;
  taxRate?: number;
}

export interface NetworkOptions {
  colonies: readonly NetworkColony[];
  infrastructure: PiInfrastructure;
  prices: Readonly<Record<number, number>>;
  revenuePrices?: Readonly<Record<number, number>>;
  taxRate: number;
  salesTaxPct: number;
}

export type InputSource = 'local' | 'routed';

export interface NetworkInput {
  typeId: number;
  name: string;
  unitsPerHour: number;
  fromPlanetId: number;
  source: InputSource;
}

export interface NetworkOpportunity {
  typeId: number;
  name: string;
  tier: PiTier;
  hostPlanetId: number;
  factories: number;
  facility: PiPinKind;
  inputs: NetworkInput[];
  unitsPerHour: number;
  marginPerHour: number;
}

function priceOf(typeId: number, prices: Readonly<Record<number, number>>): number | null {
  const price = prices[typeId];
  return price != null && Number.isFinite(price) ? price : null;
}

interface Candidate {
  typeId: number;
  name: string;
  tier: PiTier;
  facility: PiPinKind;
  demandPerFactory: { typeId: number; name: string; unitsPerHour: number }[];
  outputPerFactory: number;
  marginPerFactory: number;
}

function ratesOf(opts: NetworkOptions): { best: number; rateFor: (planetId: number) => number } {
  const byPlanet = new Map<number, number>();
  let best = Number.POSITIVE_INFINITY;
  for (const colony of opts.colonies) {
    const rate = colony.taxRate ?? opts.taxRate;
    byPlanet.set(colony.planetId, rate);
    best = Math.min(best, rate);
  }
  return {
    best: Number.isFinite(best) ? best : opts.taxRate,
    rateFor: (planetId) => byPlanet.get(planetId) ?? opts.taxRate,
  };
}

function marginPerHour(
  candidate: Omit<Candidate, 'marginPerFactory'>,
  factories: number,
  onHost: ReadonlyMap<number, number>,
  taxRate: number,
  opts: NetworkOptions,
  pi: PiData
): number {
  const books = {
    prices: opts.prices,
    ...(opts.revenuePrices ? { revenuePrices: opts.revenuePrices } : {}),
    taxRate,
    salesTaxPct: opts.salesTaxPct,
  };
  const forgone = new Map<number, number>();
  const hauledIn = new Map<number, number>();
  for (const { typeId, unitsPerHour } of candidate.demandPerFactory) {
    const units = unitsPerHour * factories;
    const local = Math.min(units, onHost.get(typeId) ?? 0);
    forgone.set(typeId, local);
    hauledIn.set(typeId, units - local);
  }
  const sale = (units: ReadonlyMap<number, number>) =>
    colonyEarnings({ saleableOutputPerHour: units, ...books }, pi).iskPerHour ?? 0;
  return (
    sale(new Map([[candidate.typeId, candidate.outputPerFactory * factories]])) -
    sale(forgone) -
    inputCosts({ drawPerHour: hauledIn, ownPerHour: hauledIn, ...books }, pi).iskPerHour
  );
}

function candidates(opts: NetworkOptions, pi: PiData): Candidate[] {
  const ok: Candidate[] = [];
  const { best } = ratesOf(opts);

  for (const [key, schematic] of Object.entries(pi.schematics)) {
    const typeId = Number(key);
    const tier = piTier(typeId, pi);
    if (tier !== 2 && tier !== 3) continue;

    const supplied = schematic.inputs.every((input) =>
      opts.colonies.some((c) => (c.exportablePerHour.get(input.typeID) ?? 0) > 0)
    );
    if (!supplied) continue;
    const selfSufficient = opts.colonies.some((colony) =>
      schematic.inputs.every((input) => (colony.exportablePerHour.get(input.typeID) ?? 0) > 0)
    );
    if (selfSufficient) continue;

    const unpriced =
      [typeId, ...schematic.inputs.map((input) => input.typeID)].some(
        (id) => priceOf(id, opts.prices) === null
      ) || priceOf(typeId, opts.revenuePrices ?? opts.prices) === null;
    if (unpriced) continue;

    const perCycle = SECONDS_PER_HOUR / schematic.cycleTime;
    const candidate = {
      typeId,
      name: schematic.name,
      tier,
      facility: schematic.facility,
      demandPerFactory: schematic.inputs.map((input) => ({
        typeId: input.typeID,
        name: input.name,
        unitsPerHour: input.quantity * perCycle,
      })),
      outputPerFactory: schematic.quantity * perCycle,
    };
    ok.push({
      ...candidate,
      marginPerFactory: marginPerHour(candidate, 1, new Map(), best, opts, pi),
    });
  }

  return ok.sort((a, b) => b.marginPerFactory - a.marginPerFactory || a.typeId - b.typeId);
}

function hostCapacity(
  remaining: PinLoad,
  colony: NetworkColony,
  candidate: Candidate,
  opts: NetworkOptions
): number {
  const room = spareCapacity({ cpu: 0, powergrid: 0 }, remaining, opts.infrastructure, {
    ...(colony.newLinkCost ? { newLinkCost: colony.newLinkCost } : {}),
  });
  return room[candidate.facility] ?? 0;
}

function factoryCost(colony: NetworkColony, candidate: Candidate, opts: NetworkOptions): PinLoad {
  const spec = opts.infrastructure.pins[candidate.facility];
  return {
    cpu: (spec?.cpu ?? 0) + (colony.newLinkCost?.cpu ?? 0),
    powergrid: (spec?.powergrid ?? 0) + (colony.newLinkCost?.powergrid ?? 0),
  };
}

export function planNetwork(opts: NetworkOptions, pi: PiData): NetworkOpportunity[] {
  const { rateFor } = ratesOf(opts);

  const supplyByColony = new Map<number, Map<number, number>>();
  for (const colony of opts.colonies) {
    const own = new Map<number, number>();
    for (const [typeId, units] of colony.exportablePerHour) if (units > 0) own.set(typeId, units);
    supplyByColony.set(colony.planetId, own);
  }
  const pooled = (typeId: number): number => {
    let total = 0;
    for (const own of supplyByColony.values()) total += own.get(typeId) ?? 0;
    return total;
  };

  const drawFrom = (
    typeId: number,
    units: number,
    hostPlanetId: number
  ): { fromPlanetId: number; unitsPerHour: number }[] => {
    const order = [...supplyByColony.entries()].sort(
      ([aId, aOwn], [bId, bOwn]) =>
        Number(bId === hostPlanetId) - Number(aId === hostPlanetId) ||
        (bOwn.get(typeId) ?? 0) - (aOwn.get(typeId) ?? 0) ||
        aId - bId
    );
    const taken: { fromPlanetId: number; unitsPerHour: number }[] = [];
    let left = units;
    for (const [planetId, own] of order) {
      if (left <= EPSILON) break;
      const available = own.get(typeId) ?? 0;
      if (available <= EPSILON) continue;
      const drawn = Math.min(left, available);
      own.set(typeId, available - drawn);
      taken.push({ fromPlanetId: planetId, unitsPerHour: drawn });
      left -= drawn;
    }
    return taken;
  };

  const remaining = new Map<number, PinLoad>(
    opts.colonies.map((colony) => [colony.planetId, { ...colony.spare }])
  );

  const opportunities: NetworkOpportunity[] = [];

  const place = (
    candidate: Candidate,
    colony: NetworkColony,
    factories: number,
    margin: number
  ): NetworkOpportunity => {
    const cost = factoryCost(colony, candidate, opts);
    const left = remaining.get(colony.planetId) ?? colony.spare;
    remaining.set(colony.planetId, {
      cpu: left.cpu - cost.cpu * factories,
      powergrid: left.powergrid - cost.powergrid * factories,
    });

    const inputs: NetworkInput[] = [];
    for (const input of candidate.demandPerFactory) {
      const unitsPerHour = input.unitsPerHour * factories;
      for (const part of drawFrom(input.typeId, unitsPerHour, colony.planetId)) {
        inputs.push({
          typeId: input.typeId,
          name: input.name,
          unitsPerHour: part.unitsPerHour,
          fromPlanetId: part.fromPlanetId,
          source: part.fromPlanetId === colony.planetId ? 'local' : 'routed',
        });
      }
    }

    return {
      typeId: candidate.typeId,
      name: candidate.name,
      tier: candidate.tier,
      hostPlanetId: colony.planetId,
      factories,
      facility: candidate.facility,
      inputs,
      unitsPerHour: candidate.outputPerFactory * factories,
      marginPerHour: margin,
    };
  };

  for (const candidate of candidates(opts, pi)) {
    const bySupply = Math.min(
      ...candidate.demandPerFactory.map((input) => pooled(input.typeId) / input.unitsPerHour)
    );
    if (Math.floor(bySupply + EPSILON) < 1) continue;

    let host: {
      colony: NetworkColony;
      factories: number;
      value: number;
      localInputs: number;
    } | null = null;
    for (const colony of opts.colonies) {
      const left = remaining.get(colony.planetId) ?? colony.spare;
      const capacity = hostCapacity(left, colony, candidate, opts);
      if (capacity <= 0) continue;
      const factories = Math.min(capacity, Math.floor(bySupply + EPSILON));
      if (factories < 1) continue;
      const value = marginPerHour(
        candidate,
        factories,
        supplyByColony.get(colony.planetId)!,
        rateFor(colony.planetId),
        opts,
        pi
      );
      if (value <= 0) continue;
      const localInputs = candidate.demandPerFactory.filter(
        (input) => (colony.exportablePerHour.get(input.typeId) ?? 0) > 0
      ).length;
      const lead = host ? value - host.value : Number.POSITIVE_INFINITY;
      const tied = Math.abs(lead) <= TIED_ISK;
      if (tied ? localInputs > (host?.localInputs ?? 0) : lead > 0) {
        host = { colony, factories, value, localInputs };
      }
    }
    if (!host) continue;
    opportunities.push(place(candidate, host.colony, host.factories, host.value));
  }

  return opportunities;
}
