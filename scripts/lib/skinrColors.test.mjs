import { describe, expect, it } from 'vitest';
import { bakeHullColors, bakeSkinrColors } from './skinrColors.mjs';

const material = (diffuse, fresnel) => ({ diffuse, fresnel, dust: [0, 0, 0], gloss: 0.4 });

describe('bakeSkinrColors', () => {
  it('takes a paint from its diffuse and a metal from its fresnel, as the ship shows them', () => {
    expect(
      bakeSkinrColors({
        223: material([1, 0, 0], [0.0078, 0.0078, 0.0078]),
        2046: material([0, 0, 0], [1, 0.5, 0]),
      })
    ).toEqual({ 223: '#ff1c1c', 2046: '#ffba00' });
  });

  it('leaves out a material without colours', () => {
    expect(bakeSkinrColors({ 5: {}, 6: material([2, 0, 0], [0, 0, 0]) })).toEqual({
      6: '#ff0000',
    });
  });
});

describe('bakeHullColors', () => {
  it("gives each ship the colour of its own paint's material in the main coat's slot", () => {
    const paint = (light) => material([light, 0, 0], [0, 0, 0]);
    const factions = {
      white: { materials: [paint(0), paint(1)] },
      dark: { materials: [paint(1), paint(0)] },
    };
    const types = { 1: ['hull', 'white'], 2: ['hull', 'dark'], 3: ['hull', 'white'] };
    const designs = { types: { 1: 10, 2: 10, 3: 20 }, slots: { 10: [2, 1], 20: [1, 2] } };
    expect(bakeHullColors({ types, factions }, designs)).toEqual({
      1: '#ff0000',
      2: '#000000',
      3: '#000000',
    });
  });
});
