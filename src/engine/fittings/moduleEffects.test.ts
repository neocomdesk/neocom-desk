import { describe, expect, it } from 'vitest';
import {
  activeModules,
  effectSeconds,
  effectsTogether,
  missileSpeeds,
  runningModules,
  sinceSeen,
  withMissileSpeeds,
} from './moduleEffects';
import type { FittingItemState, FittingSlotKind } from './types';

const fitted = (
  slot: FittingSlotKind,
  slotIndex: number,
  typeId: number,
  state: FittingItemState = 'active'
) => ({ slot, slotIndex, typeId, state });
const at = (slot: FittingSlotKind, slotIndex: number, typeId: number) => ({
  slot,
  slotIndex,
  typeId,
});

describe('activeModules', () => {
  it('keeps the active and overheated ones', () => {
    expect(
      activeModules([
        fitted('high', 0, 10),
        fitted('high', 1, 10, 'online'),
        fitted('high', 2, 11, 'overload'),
        fitted('medium', 1, 21, 'offline'),
      ])
    ).toEqual([at('high', 0, 10), at('high', 2, 11)]);
  });
});

describe('runningModules', () => {
  it('lists each type once, and the high slots a hull can have', () => {
    expect(
      runningModules([
        at('high', 0, 10),
        at('high', 2, 11),
        at('high', 900, 10),
        at('medium', 0, 20),
        at('medium', 1, 20),
      ])
    ).toEqual({ slots: [0, 2], modules: [10, 11, 20] });
  });
});

describe('sinceSeen', () => {
  const gun = at('high', 0, 10);
  const booster = at('medium', 0, 20);

  it('starts what was not active before', () => {
    expect(sinceSeen([gun], [gun, booster])).toEqual({ known: [gun], started: [booster] });
    expect(sinceSeen([gun], [gun, at('high', 1, 10)]).started).toEqual([at('high', 1, 10)]);
  });

  it('starts nothing when a module is switched off or only moves', () => {
    expect(sinceSeen([gun, booster], [gun])).toEqual({ known: [gun], started: [] });
    const moved = at('high', 3, 10);
    expect(sinceSeen([gun, booster], [moved, booster])).toEqual({
      known: [moved, booster],
      started: [],
    });
  });

  it('starts a module put in place of another type', () => {
    expect(sinceSeen([gun], [at('high', 0, 11)]).started).toEqual([at('high', 0, 11)]);
  });
});

describe('effectSeconds', () => {
  it('gives a command burst the longer time its effect needs', () => {
    expect(effectSeconds(1770)).toBeGreaterThan(15);
    expect(effectSeconds(40)).toBeGreaterThan(10);
    expect(effectSeconds(undefined)).toBe(effectSeconds(40));
  });
});

describe('effectsTogether', () => {
  const guns = { slots: [0, 1], modules: [10] };
  const repair = { slots: [2], modules: [11, 40] };

  it('runs every slot and module of the effects it is given', () => {
    expect(effectsTogether([guns, repair])).toEqual({ slots: [0, 1, 2], modules: [10, 11, 40] });
  });

  it('runs nothing without one', () => {
    expect(effectsTogether([])).toEqual({ slots: [], modules: [] });
  });
});

describe('missileSpeeds', () => {
  const flying = (chargeSpeed?: number) => ({
    weapon: { optimal: 1, falloff: 0, tracking: 0, dps: 1, chargeSpeed },
  });

  it('gives each high slot the speed its charge reached in the fit', () => {
    expect(
      missileSpeeds(
        [
          fitted('high', 0, 10),
          fitted('high', 3, 11),
          fitted('high', 4, 12),
          fitted('medium', 1, 13),
        ],
        [flying(8600), flying(4000), flying(), flying(100)]
      )
    ).toEqual({ 0: 8600, 3: 4000 });
  });

  it('knows no speed before the stats are there', () => {
    expect(missileSpeeds([fitted('high', 0, 10)], null)).toEqual({});
    expect(missileSpeeds([fitted('high', 0, 10)], [])).toEqual({});
  });
});

describe('withMissileSpeeds', () => {
  const running = { slots: [0, 2], modules: [10] };

  it('sends the speeds of the slots that run', () => {
    expect(withMissileSpeeds(running, { 0: 8600, 1: 4000 })).toEqual({
      ...running,
      speeds: { 0: 8600 },
    });
  });

  it('sends none when no running slot has one', () => {
    expect(withMissileSpeeds(running, { 1: 4000 })).toBe(running);
  });
});
