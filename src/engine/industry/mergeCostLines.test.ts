import { describe, expect, it } from 'vitest';
import { mergeCostLines } from './mergeCostLines';
import type { MaterialCostLine } from './types';

function unpricedBlueprint(neededRuns: number): MaterialCostLine {
  return {
    typeID: 100,
    baseQuantity: 1,
    quantity: 1,
    ownedQuantity: 0,
    remainingQuantity: 1,
    unitPrice: null,
    lineCost: 0,
    unpriced: true,
    acquisitionTier: { me: 0, te: 0, neededRuns },
  };
}

describe('mergeCostLines', () => {
  it('adds up the runs a blueprint nothing prices is needed for', () => {
    const merged = mergeCostLines(unpricedBlueprint(10), unpricedBlueprint(5));
    expect(merged.acquisitionTier).toEqual({ me: 0, te: 0, neededRuns: 15 });
  });

  it('keeps the run count when the two lines settled on different tiers', () => {
    const invented: MaterialCostLine = {
      ...unpricedBlueprint(0),
      acquisitionTier: {
        me: 2,
        te: 4,
        invented: true,
        pool: { neededRuns: 5, ownedRuns: 0, copyRuns: 10, copyPrice: 100 },
      },
    };
    expect(mergeCostLines(unpricedBlueprint(10), invented).acquisitionTier).toEqual({
      me: 0,
      te: 0,
      neededRuns: 15,
    });
  });
});
