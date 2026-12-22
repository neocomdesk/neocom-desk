import { describe, it, expect } from 'vitest';
import { piFixture } from '@/sde/__fixtures__/pi';
import { colonyBudget, maxColonyBudget, commandCenterHeadroom } from './colonyBudget';

const pi = piFixture();

describe('colonyBudget', () => {
  it("reads the row for the colony's own Command Center upgrade level", () => {
    expect(colonyBudget(4, pi)).toEqual({
      level: 4,
      budget: { cpu: 21_315, powergrid: 17_000 },
    });
  });

  it('has nothing to hedge, because the level is measured', () => {
    expect(colonyBudget(0, pi)).toEqual({ level: 0, budget: { cpu: 1_675, powergrid: 6_000 } });
  });

  it('clamps a level past the table rather than coming back with nothing', () => {
    expect(colonyBudget(9, pi).level).toBe(5);
    expect(colonyBudget(-2, pi).level).toBe(0);
  });

  it('never reads the budget off the skill, which would overstate an un-upgraded colony', () => {
    const atColonyLevel = colonyBudget(1, pi);
    const atSkillCeiling = maxColonyBudget(5, pi);
    expect(atColonyLevel.budget.powergrid).toBe(9_000);
    expect(atSkillCeiling.budget.powergrid).toBe(19_000);
    expect(atColonyLevel.budget.powergrid).toBeLessThan(atSkillCeiling.budget.powergrid);
  });
});

describe('maxColonyBudget', () => {
  it('reports the ceiling the trained skill allows', () => {
    expect(maxColonyBudget(4, pi)).toEqual({
      level: 4,
      assumed: false,
      budget: { cpu: 21_315, powergrid: 17_000 },
    });
  });

  it('falls back to untrained when there is no skill data, and says so', () => {
    expect(maxColonyBudget(null, pi)).toEqual({
      level: 0,
      assumed: true,
      budget: { cpu: 1_675, powergrid: 6_000 },
    });
  });

  it('keeps a confident zero distinct from no data', () => {
    expect(maxColonyBudget(0, pi).assumed).toBe(false);
  });
});

describe('commandCenterHeadroom', () => {
  const pi = piFixture({});
  const load = { ccLevel: 3, cpu: 0.4, power: 0.8 };

  it('names the fuller resource and what the next level adds', () => {
    const [from, to] = [colonyBudget(3, pi).budget, colonyBudget(4, pi).budget];
    expect(commandCenterHeadroom(load, 4, pi)).toEqual({
      limit: 'power',
      next: { level: 4, cpu: to.cpu - from.cpu, powergrid: to.powergrid - from.powergrid },
    });
    expect(commandCenterHeadroom({ ...load, cpu: 0.9 }, 4, pi).limit).toBe('cpu');
  });

  it('offers no next level past the skill, past 5, or with no skill', () => {
    expect(commandCenterHeadroom(load, 3, pi).next).toBeNull();
    expect(commandCenterHeadroom({ ...load, ccLevel: 5 }, 5, pi).next).toBeNull();
    expect(commandCenterHeadroom(load, null, pi).next).toBeNull();
  });

  it('names no limit when the load is unknown', () => {
    expect(commandCenterHeadroom({ ...load, cpu: null }, 4, pi).limit).toBeNull();
  });
});
