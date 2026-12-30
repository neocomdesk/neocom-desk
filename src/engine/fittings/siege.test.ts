import { describe, expect, it } from 'vitest';
import { hasSiegeModule, inSiege, siegeKind } from './siege';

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

describe('siegeKind', () => {
  it('names the mode by the hull that enters it', () => {
    expect(siegeKind(900)).toBe('bastion');
    expect(siegeKind(1538)).toBe('triage');
    expect(siegeKind(883)).toBe('industrialCore');
    expect(siegeKind(941)).toBe('industrialCore');
    expect(siegeKind(485)).toBe('siege');
    expect(siegeKind(undefined)).toBe('siege');
  });
});

describe('hasSiegeModule', () => {
  it('is true for a siege module in any state, false without one', () => {
    expect(hasSiegeModule([{ typeId: 1 }], groupOf)).toBe(true);
    expect(hasSiegeModule([{ typeId: 2 }], groupOf)).toBe(false);
  });
});
