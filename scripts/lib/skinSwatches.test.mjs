import { describe, expect, it } from 'vitest';
import { bakeSkinSwatches } from './skinSwatches.mjs';

const color = (r, g, b) => ({ r, g, b, a: 1 });

describe('bakeSkinSwatches', () => {
  const sets = [
    {
      _key: 22,
      colorPrimary: color(1, 0, 0),
      colorSecondary: color(0, 1, 0),
      colorHull: color(0, 0, 0),
      colorWindow: color(1, 1, 1),
    },
    { _key: 23, colorPrimary: color(0.5, 0.5, 0.5) },
    { _key: 24, colorPrimary: color(0, 0, 1), colorSecondary: color(0, 0, 1) },
  ];

  it('keeps the four colours of each material set a SKIN wears, as CSS hex', () => {
    expect(bakeSkinSwatches([{ materialSetID: 22 }, { materialSetID: 22 }], sets)).toEqual({
      22: ['#ff0000', '#00ff00', '#000000', '#ffffff'],
    });
  });

  it('leaves out a set with a colour missing, and sets no SKIN wears', () => {
    expect(bakeSkinSwatches([{ materialSetID: 23 }, { materialSetID: 99 }], sets)).toEqual({});
  });
});
