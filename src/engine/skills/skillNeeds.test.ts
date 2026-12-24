import { describe, it, expect } from 'vitest';
import type { EngineSkill } from '@/engine/types';
import { entriesToAdd, skillNeeds } from './skillNeeds';

const skill = (typeID: number, prereqs: EngineSkill['prereqs'] = []): EngineSkill => ({
  typeID,
  name: `Skill ${typeID}`,
  rank: 1,
  primary: 'perception',
  secondary: 'willpower',
  prereqs,
});

const skills = new Map([
  [1, skill(1)],
  [2, skill(2, [{ typeID: 1, level: 3 }])],
]);
const trained = new Map([[1, { level: 1, sp: 250 }]]);

describe('skillNeeds', () => {
  it('lists prerequisites first, at the highest level anything needs', () => {
    expect(skillNeeds([{ skillTypeID: 2, targetLevel: 2 }], skills, trained)).toEqual([
      { skillTypeID: 1, level: 3 },
      { skillTypeID: 2, level: 2 },
    ]);
  });

  it('leaves out what is already trained and skills the catalogue lacks', () => {
    expect(
      skillNeeds(
        [
          { skillTypeID: 1, targetLevel: 1 },
          { skillTypeID: 99, targetLevel: 1 },
        ],
        skills,
        trained
      )
    ).toEqual([]);
  });
});

describe('entriesToAdd', () => {
  const needs = [
    { skillTypeID: 1, level: 3 },
    { skillTypeID: 2, level: 2 },
  ];
  const none = { floor: 0, picked: new Map<number, number>(), skipped: new Set<number>() };

  it('adds each level above trained and planned', () => {
    expect(entriesToAdd(needs, none, trained, [{ skillTypeID: 2, targetLevel: 1 }])).toEqual([
      { skillTypeID: 1, targetLevel: 2 },
      { skillTypeID: 1, targetLevel: 3 },
      { skillTypeID: 2, targetLevel: 2 },
    ]);
  });

  it('honours a floor, a picked level and a skipped skill', () => {
    expect(
      entriesToAdd(
        needs,
        { floor: 4, picked: new Map([[1, 2]]), skipped: new Set([2]) },
        trained,
        []
      )
    ).toEqual([{ skillTypeID: 1, targetLevel: 2 }]);
  });

  it('adds nothing the plan already covers', () => {
    expect(
      entriesToAdd(needs, none, trained, [
        { skillTypeID: 1, targetLevel: 3 },
        { skillTypeID: 2, targetLevel: 2 },
      ])
    ).toEqual([]);
  });
});
