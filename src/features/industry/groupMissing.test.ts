import { describe, expect, it } from 'vitest';
import type { BuildPlanRecord } from '@/db';
import type { BuildGroupMember } from '@/engine/industry/groupRollup';
import type { MaterialCostLine } from '@/engine/industry/types';
import type { BlueprintCatalog } from './blueprintCatalog';
import { groupMissing } from './groupMissing';

const skills = (typeID: number, level: number) => ({ blueprint: { skills: [{ typeID, level }] } });
const catalog = {
  byBlueprintTypeID: new Map([
    [10, skills(1, 3)],
    [20, skills(1, 4)],
  ]),
  byProductTypeID: new Map([[500, skills(2, 1)]]),
} as unknown as BlueprintCatalog;

const plans = [
  { id: 'a', blueprintTypeID: 10 },
  { id: 'b', blueprintTypeID: 20 },
] as BuildPlanRecord[];

function member(planId: string, over: Partial<BuildGroupMember> = {}): BuildGroupMember {
  return { planId, result: { materials: [] }, ...over } as unknown as BuildGroupMember;
}

const account = new Map([[7, {}]]);

describe('groupMissing', () => {
  it('lists each missing skill once at the highest level with the plans it locks', () => {
    const { skills } = groupMissing([member('a'), member('b')], plans, [], catalog, account);
    expect(skills).toEqual([{ typeID: 1, haveLevel: 0, needLevel: 4, characterId: 7, plans: 2 }]);
  });

  it('keeps the character each shortfall was measured on', () => {
    const two = new Map<number, Record<number, number>>([
      [7, {}],
      [8, { 1: 2 }],
    ]);
    const material = { typeID: 500, quantity: 1, subBuild: { inputs: [], typeID: 500 } };
    const built = member('a', { result: { materials: [material] } as never });
    const { skills } = groupMissing([built], plans, [], catalog, two);
    expect(skills.map((s) => [s.typeID, s.characterId])).toEqual([
      [1, 8],
      [2, 7],
    ]);
  });

  it('ignores bought products', () => {
    const members = [member('a', { bought: true }), member('b', { bought: true })];
    expect(groupMissing(members, plans, [], catalog, account).skills).toEqual([]);
  });

  it('includes the skills of a component built in the job', () => {
    const material = { typeID: 500, quantity: 1, subBuild: { inputs: [], typeID: 500 } };
    const built = member('a', { result: { materials: [material] } as never });
    const { skills } = groupMissing([built], plans, [], catalog, account);
    expect(skills.map((s) => s.typeID)).toEqual([1, 2]);
  });

  it('claims nothing while skills are not loaded', () => {
    expect(groupMissing([member('a')], plans, [], catalog, new Map()).skills).toEqual([]);
  });

  it('counts blueprint rows with no source', () => {
    const tier = { me: 0, te: 0 };
    const lines = [
      { typeID: 1, unpriced: true, acquisitionTier: tier },
      { typeID: 2, unpriced: false, acquisitionTier: tier },
      { typeID: 3, unpriced: true },
    ] as unknown as MaterialCostLine[];
    expect(groupMissing([], plans, lines, catalog, account).blueprints).toBe(1);
  });
});
