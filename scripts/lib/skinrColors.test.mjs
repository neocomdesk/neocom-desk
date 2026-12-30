import { describe, expect, it } from 'vitest';
import { bakeSkinrColors } from './skinrColors.mjs';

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
