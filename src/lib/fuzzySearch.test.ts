import { describe, expect, it } from 'vitest';
import { editDistance, fuzzySearch } from './fuzzySearch';

const names = [
  'Rocket Launcher',
  'Light Missile Launcher',
  'Rocket Fuel',
  'Tritanium',
  'Rifter',
  'Caldari Navy Antimatter Charge',
];
const search = (query: string, limit = 50) =>
  fuzzySearch(names, query, { primary: (name) => name, limit });

describe('editDistance', () => {
  it('counts insert, delete, substitute and adjacent swap as one edit', () => {
    expect(editDistance('rocket', 'rocket')).toBe(0);
    expect(editDistance('rockt', 'rocket')).toBe(1);
    expect(editDistance('rocckett', 'rocket')).toBe(2);
    expect(editDistance('rokcet', 'rocket')).toBe(1);
    expect(editDistance('rucket', 'rocket')).toBe(1);
  });
});

describe('fuzzySearch', () => {
  it('finds a word with a dropped letter', () => {
    expect(search('rockt')).toEqual(['Rocket Fuel', 'Rocket Launcher']);
  });

  it('finds a word with two letters swapped', () => {
    expect(search('tritanuim')).toEqual(['Tritanium']);
  });

  it('forgives a typo in a half-typed word', () => {
    expect(search('rokcet l')[0]).toBe('Rocket Launcher');
    expect(search('tritan')).toEqual(['Tritanium']);
  });

  it('finds a typo in the middle of a longer query', () => {
    expect(search('antimater')).toEqual(['Caldari Navy Antimatter Charge']);
  });

  it('ranks the closer match first, then alphabetical', () => {
    expect(search('riftor')).toEqual(['Rifter']);
    expect(search('rocket fual')).toEqual(['Rocket Fuel']);
  });

  it('returns nothing for gibberish and for an empty query', () => {
    expect(search('zzzzzz')).toEqual([]);
    expect(search('   ')).toEqual([]);
  });

  it('forgives nothing in a three-letter query, which would match too much', () => {
    expect(search('rix')).toEqual([]);
  });

  it('checks each word on its own, so a typo can sit beside skipped or reordered words', () => {
    expect(search('caldri charge')).toEqual(['Caldari Navy Antimatter Charge']);
    expect(search('launcher rokcet')).toEqual(['Rocket Launcher']);
  });

  it('needs every word to match', () => {
    expect(search('rokcet zzzzzz')).toEqual([]);
  });

  it('forgives a typo in a query longer than 40 characters', () => {
    const crystal = 'Ubiquitous Moon Mining Crystal Type B II';
    const hits = fuzzySearch(
      [crystal, 'Ubiquitous Moon Mining Crystal Type A II'],
      'ubiquitious moon mining crystals type b 2',
      { primary: (name) => name, limit: 50 }
    );
    expect(hits).toEqual([crystal]);
  });

  it('never forgives a wrong number', () => {
    expect(
      fuzzySearch(['Salvo 1250 Cannon'], 'salov 1350', { primary: (name) => name, limit: 50 })
    ).toEqual([]);
  });

  it('puts the name with the fewest words first among equally close names', () => {
    const bars = ['Alloyed Tritanium Bar', 'Tritanium'];
    expect(fuzzySearch(bars, 'tritanuim', { primary: (name) => name, limit: 50 })).toEqual([
      'Tritanium',
      'Alloyed Tritanium Bar',
    ]);
  });

  it('lets the caller order equally close names, but never above a closer one', () => {
    const last = (name: string) => (name === 'Rocket Fuel' ? 1 : 0);
    const tieBreak = (a: string, b: string) => last(a) - last(b);
    const options = { primary: (name: string) => name, limit: 50, tieBreak };
    expect(fuzzySearch(names, 'rockt', options)).toEqual(['Rocket Launcher', 'Rocket Fuel']);
    expect(fuzzySearch(['Rockat Launcher', 'Rocket Fuel'], 'rocket', options)).toEqual([
      'Rocket Fuel',
      'Rockat Launcher',
    ]);
  });

  it('honours the limit', () => {
    expect(search('rockt', 1)).toEqual(['Rocket Fuel']);
  });
});
