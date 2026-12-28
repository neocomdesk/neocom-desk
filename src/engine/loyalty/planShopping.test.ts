import { describe, expect, it } from 'vitest';
import { planShopping } from './planShopping';

const TRIT = 34;
const PYE = 35;
const line = (times: number, ...materials: [number, number][]) => ({
  times,
  materials: materials.map(([typeID, quantity]) => ({ typeID, quantity })),
});

describe('planShopping', () => {
  it('adds up each material across every redemption of every build line', () => {
    expect(planShopping([line(3, [TRIT, 100], [PYE, 5]), line(2, [TRIT, 10])], new Map())).toEqual([
      { typeID: TRIT, quantity: 320 },
      { typeID: PYE, quantity: 15 },
    ]);
  });

  it('takes owned stock off once, and leaves out what is fully covered', () => {
    const owned = new Map([
      [TRIT, 50],
      [PYE, 999],
    ]);
    expect(planShopping([line(3, [TRIT, 100], [PYE, 5])], owned)).toEqual([
      { typeID: TRIT, quantity: 250 },
    ]);
  });

  it('leaves out blueprints, which Multibuy cannot buy', () => {
    const materials = [{ typeID: TRIT, quantity: 1, acquisitionTier: 'invent' }];
    expect(planShopping([{ times: 2, materials }], new Map())).toEqual([]);
  });
});
