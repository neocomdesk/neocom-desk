import { describe, expect, it } from 'vitest';
import { planReactionMix, type ReactionFormula, type ReactionMixInput } from './reactionMix';

const DAY = 86_400;

function formula(over: Partial<ReactionFormula> = {}): ReactionFormula {
  return {
    key: 'a',
    characterId: 1,
    productTypeId: 100,
    marketKey: '1:100',
    copies: 1,
    secondsPerRun: DAY / 10,
    maxRunsPerJob: 1000,
    unitsPerRun: 10,
    dailyUnits: 1_000_000,
    materials: [{ typeId: 7, baseQuantity: 100, unitPrice: 1 }],
    materialModifier: 1,
    feePerRun: 0,
    revenuePerRun: 200,
    ...over,
  };
}

function input(over: Partial<ReactionMixInput> = {}): ReactionMixInput {
  return {
    formulas: [formula()],
    budget: 1_000_000,
    slots: 5,
    days: 1,
    sharePct: 100,
    freeSlots: new Map([[1, 10]]),
    ...over,
  };
}

describe('planReactionMix', () => {
  it('runs one job per owned formula copy for the whole period', () => {
    const mix = planReactionMix(input({ formulas: [formula({ copies: 2 })] }));
    expect(mix.jobs.map((job) => job.runs)).toEqual([10, 10]);
    expect(mix.spend).toBe(2000);
    expect(mix.profit).toBe(2000);
    expect(mix.seconds).toBe(DAY);
    expect(mix.materials).toEqual([{ typeId: 7, quantity: 2000 }]);
  });

  it('shortens a job to fit the budget', () => {
    const mix = planReactionMix(input({ budget: 350 }));
    expect(mix.jobs).toHaveLength(1);
    expect(mix.jobs[0].runs).toBe(3);
    expect(mix.spend).toBe(300);
  });

  it('counts the job fee against the budget', () => {
    const mix = planReactionMix(input({ budget: 350, formulas: [formula({ feePerRun: 20 })] }));
    expect(mix.jobs[0].runs).toBe(2);
    expect(mix.spend).toBe(240);
  });

  it('says what cut a job short of the full period', () => {
    const cap = (over: Partial<ReactionMixInput>) => planReactionMix(input(over)).jobs[0].cappedBy;
    expect(cap({})).toBeNull();
    expect(cap({ budget: 350 })).toBe('budget');
    expect(cap({ formulas: [formula({ dailyUnits: 50 })] })).toBe('sales');
  });

  it('never uses more jobs than the slots asked for or the pilot has free', () => {
    const formulas = [formula({ copies: 9 })];
    expect(planReactionMix(input({ formulas, slots: 3 })).jobs).toHaveLength(3);
    expect(planReactionMix(input({ formulas, freeSlots: new Map([[1, 2]]) })).jobs).toHaveLength(2);
    expect(planReactionMix(input({ formulas, freeSlots: new Map() })).jobs).toHaveLength(0);
  });

  it('shares the market cap of a product between its jobs', () => {
    const mix = planReactionMix(
      input({ sharePct: 10, formulas: [formula({ copies: 3, dailyUnits: 1500 })] })
    );
    expect(mix.jobs.map((job) => job.runs)).toEqual([10, 5]);
  });

  it('says why slots are left idle', () => {
    const idle = (over: Partial<ReactionMixInput>) => planReactionMix(input(over)).idle;
    const many = formula({ copies: 9 });
    expect(idle({ formulas: [many], slots: 3 })).toBeNull();
    expect(idle({ formulas: [many], budget: 1500 })).toBe('budget');
    expect(idle({ formulas: [formula({ copies: 9, dailyUnits: 100 })] })).toBe('sales');
    expect(idle({ formulas: [formula()] })).toBe('formulas');
    expect(idle({ formulas: [formula(), formula({ key: 'loss', revenuePerRun: 50 })] })).toBe(
      'unprofitable'
    );
  });

  it('counts the slots it could fill', () => {
    expect(planReactionMix(input({ slots: 11, freeSlots: new Map([[1, 4]]) })).slots).toBe(4);
  });

  it('keeps a separate market cap for each region', () => {
    const mix = planReactionMix(
      input({
        formulas: [
          formula({ key: 'jita', marketKey: '1:100' }),
          formula({ key: 'quiet', marketKey: '2:100', dailyUnits: 0 }),
        ],
      })
    );
    expect(mix.jobs.map((job) => job.formulaKey)).toEqual(['jita']);
  });

  it('scales the market cap with the days', () => {
    const mix = planReactionMix(
      input({ days: 3, formulas: [formula({ dailyUnits: 50, maxRunsPerJob: 1000 })] })
    );
    expect(mix.jobs[0].runs).toBe(15);
  });

  it('skips reactions that lose money or do not sell', () => {
    const mix = planReactionMix(
      input({
        formulas: [
          formula({ key: 'loss', revenuePerRun: 50 }),
          formula({ key: 'dead', dailyUnits: 0 }),
        ],
      })
    );
    expect(mix.jobs).toEqual([]);
    expect(mix.spend).toBe(0);
  });

  it('prefers the most profit per job when slots bind', () => {
    const big = formula({
      key: 'big',
      productTypeId: 1,
      materials: [{ typeId: 7, baseQuantity: 1000, unitPrice: 1 }],
      revenuePerRun: 1500,
    });
    const cheap = formula({ key: 'cheap', productTypeId: 2 });
    const mix = planReactionMix(input({ formulas: [cheap, big], slots: 1 }));
    expect(mix.jobs.map((job) => job.formulaKey)).toEqual(['big']);
  });

  it('prefers the most profit per ISK when the budget binds', () => {
    const big = formula({
      key: 'big',
      productTypeId: 1,
      materials: [{ typeId: 7, baseQuantity: 1000, unitPrice: 1 }],
      revenuePerRun: 1500,
    });
    const cheap = formula({ key: 'cheap', productTypeId: 2, copies: 5 });
    const mix = planReactionMix(input({ formulas: [big, cheap], budget: 5000 }));
    expect(mix.jobs.every((job) => job.formulaKey === 'cheap')).toBe(true);
    expect(mix.profit).toBe(5000);
  });

  it('rounds materials once for the whole job, never below one a run', () => {
    const mix = planReactionMix(
      input({
        formulas: [
          formula({
            materialModifier: 0.976,
            materials: [
              { typeId: 7, baseQuantity: 100, unitPrice: 1 },
              { typeId: 8, baseQuantity: 1, unitPrice: 1 },
            ],
          }),
        ],
      })
    );
    expect(mix.materials).toEqual([
      { typeId: 7, quantity: 976 },
      { typeId: 8, quantity: 10 },
    ]);
  });
});
