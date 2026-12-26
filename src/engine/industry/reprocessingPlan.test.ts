import { describe, expect, it } from 'vitest';
import type { BuyableOre } from './oreBuyPlan';
import { planReprocessing } from './reprocessingPlan';

const HELIUM = 16274;
const STRONTIUM = 16275;
const icicle: BuyableOre = {
  typeId: 3,
  portionSize: 1,
  materials: [
    { typeId: HELIUM, quantity: 400 },
    { typeId: STRONTIUM, quantity: 2 },
  ],
  efficiency: 0.5,
  unitPrice: 1000,
  unitVolume: 100,
};
const needs = { [HELIUM]: 1000, [STRONTIUM]: 100 };
const plan = (directPrices: Record<number, number>) =>
  planReprocessing({ needs, ores: [icicle], ordering: 'cost', directPrices });

describe('planReprocessing', () => {
  it('buys ice for the isotopes and tops up a scarce product direct', () => {
    const route = plan({ [HELIUM]: 10, [STRONTIUM]: 50 });
    expect(route.purchases).toMatchObject([{ typeId: 3, units: 5 }]);
    expect(route.topUp).toEqual({ [STRONTIUM]: 95 });
    expect(route.leftovers).toEqual({});
  });

  it('covers everything from ice when the scarce product has no direct price', () => {
    const route = plan({ [HELIUM]: 10 });
    expect(route.purchases).toMatchObject([{ typeId: 3, units: 100 }]);
    expect(route.topUp).toEqual({});
    expect(route.leftovers).toEqual({ [HELIUM]: 19000 });
  });

  it('never buys more ice because the leftovers would sell', () => {
    const route = planReprocessing({
      needs,
      ores: [icicle],
      ordering: 'cost',
      directPrices: { [HELIUM]: 10, [STRONTIUM]: 50 },
      mineralPrices: { [HELIUM]: 50 },
    });
    expect(route.purchases).toMatchObject([{ units: 5 }]);
  });

  it('counts the reprocessing tax when choosing what ice covers', () => {
    const route = (reprocessingTaxRate: number) =>
      planReprocessing({
        needs,
        ores: [icicle],
        ordering: 'cost',
        directPrices: { [HELIUM]: 10, [STRONTIUM]: 1010 },
        mineralPrices: { [HELIUM]: 9 },
        reprocessingTaxRate,
      });
    expect(route(0).topUp).toEqual({});
    expect(route(0.1).topUp).toEqual({ [STRONTIUM]: 95 });
  });

  it('picks the lightest mix, not the cheapest, when hauling matters', () => {
    const route = planReprocessing({
      needs,
      ores: [icicle],
      ordering: 'volume',
      directPrices: { [HELIUM]: 10, [STRONTIUM]: 1_000_000 },
      directVolumes: { [HELIUM]: 0.03, [STRONTIUM]: 3 },
    });
    expect(route.topUp).toEqual({ [STRONTIUM]: 95 });
  });

  it('tops up what nothing reprocesses into', () => {
    const route = planReprocessing({
      needs: { 34: 10, [HELIUM]: 200 },
      ores: [icicle],
      ordering: 'cost',
    });
    expect(route.uncovered).toEqual([34]);
    expect(route.topUp).toEqual({ 34: 10 });
  });
});
