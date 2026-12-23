import { describe, expect, it } from 'vitest';
import { piTier } from '@/engine/pi/chain';
import { buildChainEstimate } from '../chainEstimateModel';
import { buildPlanAdvice, hubBooks, type PlanAdviceInput } from '../planAdviceModel';
import { rawInputsOf } from '../productPlanets';
import { buildBestToBuildView, chainSources, type BestToBuildInput } from './bestToBuildView';
import {
  GAS,
  HOST,
  NO_PRICES,
  ROBOTICS,
  barren,
  gas,
  host,
  pi,
  planInput,
} from './planFixture.testutil';

const viewOf = (input: PlanAdviceInput = planInput(), over: Partial<BestToBuildInput> = {}) => {
  const advice = buildPlanAdvice(input);
  return {
    advice,
    view: buildBestToBuildView({
      advice,
      pi,
      colonies: input.snapshot.colonies,
      filter: 'any',
      chainOf: () => null,
      ...over,
    }),
  };
};

const skills = (interplanetaryConsolidation: number) => ({
  commandCenterUpgrades: 5,
  interplanetaryConsolidation,
});

describe('what is best to build', () => {
  it('ranks what the pilot’s own planet types can host, five first', () => {
    const { view } = viewOf();
    const rows = [...view.top, ...view.rest];
    expect(view.hasColonies).toBe(true);
    expect(view.top).toHaveLength(5);
    expect(rows.every((row) => ['temperate', 'gas'].includes(row.planetType))).toBe(true);
    expect(rows.every((row) => row.ownPlanetIds.length > 0)).toBe(true);
    const isk = rows.map((row) => row.iskPerDay);
    expect(isk).toEqual([...isk].sort((a, b) => b - a));
  });

  it('ranks every planet type for a pilot with no colonies', () => {
    const { view } = viewOf(planInput([]));
    expect(view.hasColonies).toBe(false);
    expect(view.top).toHaveLength(5);
    expect(view.addPlanet).toBeNull();
    expect(view.biggerChains).toBeNull();
    const types = new Set([...view.top, ...view.rest].map((row) => row.planetType));
    expect(types.size).toBeGreaterThan(2);
  });

  it('filters by tier', () => {
    const { view } = viewOf(undefined, { filter: 'p2' });
    expect(view.top.length).toBeGreaterThan(0);
    expect([...view.top, ...view.rest].every((row) => row.tier === 2)).toBe(true);
  });

  it('gives each row its buildings and its haul for a week', () => {
    const { advice, view } = viewOf();
    const [row] = view.top;
    const source = advice.recipeRows.find(
      (each) => each.typeId === row.typeId && each.planetType === row.planetType
    )!;
    expect(row.m3PerWeek).toBeCloseTo(source.m3PerDay * 7, 6);
    expect(row.parts!.extractors).toBe(source.layout!.pins.extractorControlUnit);
  });

  it('flags a price spike and thin sales with the real numbers only', () => {
    const [first] = viewOf().view.top;
    expect(first).toMatchObject({ spikePct: null, thin: null });
    const flagged = viewOf(undefined, {
      vsMedianPct: new Map([[first.typeId, 34]]),
      tradesPerDay: new Map([[first.typeId, 10]]),
    }).view.top[0];
    expect(flagged.spikePct).toBe(34);
    expect(flagged.thin).toMatchObject({ planPerDay: first.unitsPerDay, tradesPerDay: 10 });
    expect(flagged.iskPerDay).toBe(first.iskPerDay);
    const calm = viewOf(undefined, { vsMedianPct: new Map([[first.typeId, 5]]) }).view.top[0];
    expect(calm.spikePct).toBeNull();
  });

  it('has nothing to rank without prices, and says how many are missing one', () => {
    const { view } = viewOf(planInput(undefined, { books: hubBooks(NO_PRICES, 5) }));
    expect(view.top).toEqual([]);
    expect(view.unpricedCount).toBeGreaterThan(0);
    expect(view.addPlanet!.rows[0].unlocks.length).toBeGreaterThan(0);
    expect(view.addPlanet!.rows.every((row) => row.gainPerDay === null)).toBe(true);
  });
});

describe('adding a planet', () => {
  it('takes off the lowest colony only when every slot is used', () => {
    const full = viewOf(planInput(undefined, { skills: skills(1) }));
    const add = full.view.addPlanet!;
    expect(add.slots).toMatchObject({ used: 2, allowed: 2, free: 0 });
    const lowest = [...full.advice.colonies].sort(
      (a, b) => a.afterQuickWinsPerDay! - b.afterQuickWinsPerDay!
    )[0];
    expect(add.givesUp).toMatchObject({
      planetId: lowest.planetId,
      perDay: lowest.afterQuickWinsPerDay,
    });
    const row = add.rows.find((each) => each.best)!;
    expect(row.gainPerDay).toBeCloseTo(row.best!.iskPerDay - lowest.afterQuickWinsPerDay!, 6);

    const free = viewOf().view.addPlanet!;
    expect(free.givesUp).toBeNull();
    const same = free.rows.find((each) => each.planetType === row.planetType)!;
    expect(same.gainPerDay).toBe(same.best!.iskPerDay);
  });

  it('counts only products no owned type can make alone, whatever the tier filter', () => {
    const any = viewOf().view.addPlanet!;
    const p1 = viewOf(undefined, { filter: 'p1' }).view.addPlanet!;
    expect(p1).toEqual(any);
    expect(any.rows.map((row) => row.planetType)).not.toContain('gas');
    for (const row of any.rows) {
      expect(row.unlocks.every((typeId) => piTier(typeId, pi) <= 2)).toBe(true);
      if (row.best) expect(row.unlocks).toContain(row.best.typeId);
    }
  });

  it('says when a colony could not be measured', () => {
    expect(viewOf().view.addPlanet!.someUnmeasured).toBe(false);
    const input = planInput([host(), { ...gas(), noDetail: true }]);
    expect(viewOf(input).view.addPlanet!.someUnmeasured).toBe(true);
  });
});

describe('bigger chains', () => {
  const colonies = [host(), gas(), barren()];

  it('lists what the planets make between them, with the same estimate as the Map', () => {
    const input = planInput(colonies);
    const { chainBasis } = buildPlanAdvice(input);
    const chainOf = (typeId: number) => buildChainEstimate(typeId, chainBasis, pi);
    const { rows, pending } = viewOf(input, { chainOf }).view.biggerChains!;
    expect(pending).toBe(false);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.sources.missingRawTypeIds).toEqual([]);
      expect(row.estimate).toEqual(chainOf(row.typeId));
    }
  });

  it('says it is still working while an estimate is on its way', () => {
    const { biggerChains } = viewOf(planInput(colonies), { chainOf: () => undefined }).view;
    expect(biggerChains).toEqual({ rows: [], pending: true });
  });

  it('says which raws are missing and which of the pilot’s planets have the others', () => {
    const own = planInput().snapshot.colonies;
    const sources = chainSources(ROBOTICS, own, pi);
    expect(sources.makeable).toBe(false);
    expect(sources.raws.map((raw) => raw.rawTypeId)).toEqual(rawInputsOf(ROBOTICS, pi));
    expect(sources.missingRawTypeIds.length).toBeGreaterThan(0);
    for (const raw of sources.raws) {
      expect(raw.hostTypes.length).toBeGreaterThan(0);
      expect(raw.ownPlanetIds.every((id) => [HOST, GAS].includes(id))).toBe(true);
    }
  });
});
