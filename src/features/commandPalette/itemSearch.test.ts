import { describe, expect, it } from 'vitest';
import { buildItemIndex, searchItems } from './itemSearch';

function names(catalogue: readonly string[], query: string, ships: readonly string[] = []) {
  const index = buildItemIndex(
    catalogue.map((name, i) => ({
      typeId: i + 1,
      name,
      isShip: ships.includes(name),
    }))
  );
  return searchItems(index, query, 6).map((item) => item.name);
}

describe('searchItems', () => {
  it('puts Damage Control I and II ahead of named variants for a shorthand', () => {
    expect(
      names(
        [
          "'Basic' Damage Control",
          'Assault Damage Control I',
          'Damage Control II',
          'Damage Control I',
        ],
        'dam con'
      ).slice(0, 2)
    ).toEqual(['Damage Control I', 'Damage Control II']);
  });

  it('puts real items above blueprints and SKINs', () => {
    expect(
      names(['Rifter Blueprint', 'Rifter Absent Heroes SKIN', 'Rifter Fleet Booster'], 'rifter')
    ).toEqual(['Rifter Fleet Booster', 'Rifter Blueprint', 'Rifter Absent Heroes SKIN']);
  });

  it('puts a mid-word hit below every word that starts with the query', () => {
    expect(names(['Drifter Crate', 'Rifter Blueprint'], 'rifter')).toEqual([
      'Rifter Blueprint',
      'Drifter Crate',
    ]);
  });

  it('puts an exact name first, then ships', () => {
    expect(
      names(['Ferox Array', 'Ferox Navy Issue', 'Ferox'], 'ferox', ['Ferox Navy Issue'])
    ).toEqual(['Ferox', 'Ferox Navy Issue', 'Ferox Array']);
  });

  it('matches words out of order of typing, so "navy raven" finds the Raven Navy Issue', () => {
    expect(names(['Raven Navy Issue'], 'navy raven')).toEqual(['Raven Navy Issue']);
  });

  it('returns nothing for an empty query', () => {
    expect(names(['Rifter'], '  ')).toEqual([]);
  });
});
