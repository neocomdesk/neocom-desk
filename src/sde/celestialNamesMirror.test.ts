import { describe, expect, it } from 'vitest';
import * as mirror from '../../functions/src/celestialNames';
import { moonName, romanNumeral } from './celestialNames';

describe('functions/src/celestialNames mirror', () => {
  it('numbers planets in Roman numerals as the client does', () => {
    for (let n = 1; n <= 60; n++) expect(mirror.romanNumeral(n)).toBe(romanNumeral(n));
  });

  it('names moons as the client does', () => {
    for (const [system, planet, moon] of [
      ['Jita', 4, 4],
      ['Efa', 9, 1],
      ['Amarr', 14, 12],
      ['Tama', 49, 3],
    ] as const) {
      expect(mirror.moonName(system, planet, moon)).toBe(moonName(system, planet, moon));
    }
  });
});
