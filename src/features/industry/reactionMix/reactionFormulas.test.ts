import { describe, expect, it } from 'vitest';
import { DEFAULT_FACILITY_DEFAULTS } from '../facilityDefaults';
import { DEFAULT_REACTION_FACILITY_DEFAULTS } from '../reactionFacilityDefaults';
import type { OpportunityRow } from '../opportunities';
import { reactionFormulas, type ReactionFormulaData } from './reactionFormulas';

const row = {
  candidate: {
    id: '1:11',
    characterId: 1,
    characterName: 'Arden',
    blueprint: { item_id: 11, type_id: 46209, runs: -1, quantity: 3 },
    catalogEntry: {
      blueprintTypeID: 46209,
      productTypeID: 16679,
      productName: 'Fullerides',
      blueprint: {
        name: 'Fullerides Reaction Formula',
        activity: 'reaction',
        time: 10800,
        maxProductionLimit: 1000,
        materials: [{ typeID: 7, quantity: 100 }],
        products: [{ typeID: 16679, quantity: 3000 }],
        skills: [{ typeID: 45746, level: 3 }],
      },
    },
  },
  result: {
    seconds: 100,
    netRevenue: 5000,
    unpriceable: false,
    materials: [{ typeID: 7, unitPrice: 2 }],
    jobFee: { total: 10 },
    hauling: {
      total: 0,
      rate: { iskPerM3: 1, includeProduct: false, volumeFor: () => 0.5 },
    },
  },
  hub: { id: 'jita', regionId: 10000002 },
  defaultsFrom: null,
} as unknown as OpportunityRow;

function data(over: Partial<ReactionFormulaData> = {}): ReactionFormulaData {
  return {
    facilityDefaults: {
      manufacturing: DEFAULT_FACILITY_DEFAULTS,
      reaction: DEFAULT_REACTION_FACILITY_DEFAULTS,
    },
    ownedByCharacter: new Map([[1, [row.candidate.blueprint]]]),
    runningJobs: new Map(),
    dailyUnits: new Map([['10000002:16679', 900]]),
    accountSkills: new Map(),
    ...over,
  };
}

describe('reactionFormulas', () => {
  it('leaves out copies that are running a job', () => {
    const runningJobs = new Map([[1, [{ blueprint_id: 11 } as never]]]);
    expect(reactionFormulas([row], data({ runningJobs })).formulas[0].copies).toBe(2);
  });

  it('charges hauling on every input, whatever stock is on hand', () => {
    expect(reactionFormulas([row], data()).formulas[0].feePerRun).toBe(60);
  });

  it('leaves out a formula its owner lacks the skill for', () => {
    const accountSkills = new Map([[1, {}]]);
    expect(reactionFormulas([row], data({ accountSkills }))).toMatchObject({
      formulas: [],
      unskilled: 1,
    });
  });
});
