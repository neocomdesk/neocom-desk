import { describe, it, expect } from 'vitest';
import type { EngineSkill } from '@/engine/types';
import { entriesToAdd, needTargets, skillNeeds, type NeedChoices } from './skillNeeds';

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

describe('skillNeeds', () => {
  it('lists prerequisites first, at the highest level anything needs, trained or not', () => {
    expect(skillNeeds([{ skillTypeID: 2, targetLevel: 2 }], skills)).toEqual([
      { skillTypeID: 1, level: 3 },
      { skillTypeID: 2, level: 2 },
    ]);
  });

  it('leaves out skills the catalogue lacks', () => {
    expect(skillNeeds([{ skillTypeID: 99, targetLevel: 1 }], skills)).toEqual([]);
  });
});

describe('needTargets', () => {
  const needs = [
    { skillTypeID: 1, level: 3 },
    { skillTypeID: 2, level: 2 },
  ];
  const choose = (over: Partial<NeedChoices> = {}): NeedChoices => ({
    floor: 0,
    picked: new Map(),
    skipped: new Set(),
    ...over,
  });
  const nothing: (skillTypeID: number) => number = () => 0;
  const targets = (choices: NeedChoices, covered = nothing) =>
    needTargets(needs, choices, skills, covered).map((t) => t.target);

  it('holds a prerequisite at the level a chosen skill requires', () => {
    expect(targets(choose({ skipped: new Set([1]) }))).toEqual([3, 2]);
    expect(targets(choose({ picked: new Map([[1, 1]]) }))).toEqual([3, 2]);
  });

  it('frees the prerequisite once the skill needing it is skipped or already held', () => {
    expect(targets(choose({ skipped: new Set([1, 2]) }))).toEqual([0, 0]);
    expect(targets(choose({ skipped: new Set([1]) }), (id) => (id === 2 ? 2 : 0))).toEqual([0, 2]);
  });

  it('raises every skill to the floor, including one already part-trained', () => {
    const trained = (id: number) => (id === 1 ? 3 : 0);
    expect(
      entriesToAdd(needTargets(needs, choose({ floor: 4 }), skills, trained), trained)
    ).toEqual([
      { skillTypeID: 1, targetLevel: 4 },
      { skillTypeID: 2, targetLevel: 1 },
      { skillTypeID: 2, targetLevel: 2 },
      { skillTypeID: 2, targetLevel: 3 },
      { skillTypeID: 2, targetLevel: 4 },
    ]);
  });
});
