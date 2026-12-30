import { describe, expect, it } from 'vitest';
import { inSiege } from './siege';

const groups: Record<number, number> = { 1: 515, 2: 53 };
const groupOf = (typeId: number) => groups[typeId];

describe('inSiege', () => {
  it('is true while a siege module runs, hot or not', () => {
    expect(inSiege([{ typeId: 1, state: 'active' }], groupOf)).toBe(true);
    expect(inSiege([{ typeId: 1, state: 'overload' }], groupOf)).toBe(true);
  });

  it('is false for a siege module that is not running', () => {
    expect(inSiege([{ typeId: 1, state: 'online' }], groupOf)).toBe(false);
    expect(inSiege([{ typeId: 1, state: 'offline' }], groupOf)).toBe(false);
  });

  it('is false for other running modules', () => {
    expect(inSiege([{ typeId: 2, state: 'active' }], groupOf)).toBe(false);
    expect(inSiege([], groupOf)).toBe(false);
  });
});
