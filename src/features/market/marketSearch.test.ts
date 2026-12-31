import { describe, it, expect } from 'vitest';
import type { MarketGroupNode, MarketTypeEntry } from '@/sde/marketTypes';
import { marketGroupPath, searchMarket } from './marketSearch';

const FRIGATES = 1361;
const SHIPS = 4;
const BLUEPRINTS = 2;
const SKINS = 1954;
const BATTLESHIP_SKINS = 90;

const groupsById = new Map<number, MarketGroupNode>(
  [
    { id: SHIPS, name: 'Ships', parentId: null, hasTypes: false },
    { id: FRIGATES, name: 'Frigates', parentId: SHIPS, hasTypes: false },
    { id: 64, name: 'Minmatar', parentId: FRIGATES, hasTypes: true },
    { id: BLUEPRINTS, name: 'Blueprints & Reactions', parentId: null, hasTypes: true },
    { id: SKINS, name: 'Ship SKINs', parentId: null, hasTypes: false },
    { id: BATTLESHIP_SKINS, name: 'Battleships', parentId: SKINS, hasTypes: true },
  ].map((group) => [group.id, group])
);

let nextId = 1;
const type = (name: string, marketGroupId = 64): MarketTypeEntry => ({
  typeId: nextId++,
  name,
  marketGroupId,
  volume: 1,
});
const HULLS = [type('Rifter'), type('Punisher'), type('Rupture')];
const search = (types: readonly MarketTypeEntry[], query: string) =>
  searchMarket(types, groupsById, query);
const names = (types: readonly MarketTypeEntry[], query: string) =>
  search(types, query)?.matches.map(({ entry }) => entry.name);

describe('searchMarket', () => {
  it('does not search under 3 characters', () => {
    expect(search(HULLS, 'ri')).toBeNull();
    expect(search(HULLS, '  ri  ')).toBeNull();
    expect(search(HULLS, '')).toBeNull();
  });

  it('matches anywhere in the name, whatever the case', () => {
    expect(names(HULLS, 'UNIS')).toEqual(['Punisher']);
  });

  it('reports no match as an empty result', () => {
    expect(search(HULLS, 'nonexistent')).toEqual({
      query: 'nonexistent',
      matches: [],
      categories: [],
      fuzzy: false,
    });
  });

  it.each(['raven', 'ravne'])('ranks hulls, then blueprints, then SKINs: %s', (query) => {
    const types = [
      type('Raven Ace SKIN', BATTLESHIP_SKINS),
      type('Raven Blueprint', BLUEPRINTS),
      type('Raven State Issue'),
      type('Raven'),
    ];
    expect(names(types, query)).toEqual([
      'Raven',
      'Raven State Issue',
      'Raven Blueprint',
      'Raven Ace SKIN',
    ]);
  });

  it('puts an exact name first, whatever its category', () => {
    const types = [type('Raven Blueprint Hull'), type('Raven Blueprint', BLUEPRINTS)];
    expect(names(types, ' raven blueprint ')?.[0]).toBe('Raven Blueprint');
  });

  it('puts a word that starts with the query above one that only contains it', () => {
    const types = [type('Vigilant'), type('Gila Blueprint', BLUEPRINTS)];
    expect(names(types, 'gila')).toEqual(['Gila Blueprint', 'Vigilant']);
  });

  it('counts every match per top-level category, in the order they first appear', () => {
    const types = [
      type('Raven Ace SKIN', BATTLESHIP_SKINS),
      type('Raven Tiger SKIN', BATTLESHIP_SKINS),
      type('Raven'),
    ];
    expect(search(types, 'raven')?.categories).toEqual([
      { id: SHIPS, count: 1 },
      { id: SKINS, count: 2 },
    ]);
  });

  it('falls back to close names only when nothing matches as typed', () => {
    expect(search(HULLS, 'rifetr')?.fuzzy).toBe(true);
    expect(names(HULLS, 'rifetr')).toEqual(['Rifter']);
    expect(search(HULLS, 'rifte')?.fuzzy).toBe(false);
  });

  it('finds a name typed without its space or its quotes', () => {
    const types = [type('Rocket Fuel'), type("'Augmented' Wasp")];
    expect(names(types, 'rocketfuel')).toEqual(['Rocket Fuel']);
    expect(names(types, 'augmented wasp')).toEqual(["'Augmented' Wasp"]);
  });
});

describe('marketGroupPath', () => {
  it('names the top category, the parent and the group', () => {
    expect(marketGroupPath(64, groupsById)).toEqual(['Ships', 'Frigates', 'Minmatar']);
  });

  it('names each group once', () => {
    expect(marketGroupPath(BATTLESHIP_SKINS, groupsById)).toEqual(['Ship SKINs', 'Battleships']);
    expect(marketGroupPath(BLUEPRINTS, groupsById)).toEqual(['Blueprints & Reactions']);
  });
});
