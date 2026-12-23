import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PiData } from '@/sde/types';
import { canMakeWith, rawInputsOf } from './productPlanets';

const pi = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/data/pi.json'), 'utf8')
) as PiData;
const idOf = (name: string) => {
  const raw = pi.raw.find((r) => r.name === name);
  if (raw) return raw.typeID;
  return Number(Object.entries(pi.schematics).find(([, s]) => s.name === name)?.[0]);
};

describe('productPlanets', () => {
  it('a raw is its own input', () => {
    const felsic = idOf('Felsic Magma');
    expect(rawInputsOf(felsic, pi)).toEqual([felsic]);
  });

  it('canMakeWith follows the planet types on offer', () => {
    const silicon = idOf('Silicon');
    expect(canMakeWith(silicon, pi, new Set(['lava']))).toBe(true);
    expect(canMakeWith(silicon, pi, new Set(['gas']))).toBe(false);
    expect(canMakeWith(silicon, pi, new Set())).toBe(false);
  });
});
