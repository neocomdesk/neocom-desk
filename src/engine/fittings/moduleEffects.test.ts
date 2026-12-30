import { describe, expect, it } from 'vitest';
import {
  activeModules,
  effectIsOn,
  effectSeconds,
  previewedModules,
  runningModules,
  sinceSeen,
  type ModuleEffect,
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

const GUNS: ModuleEffect = { kind: 'guns', slots: [0, 1], modules: [10] };
const PROPULSION: ModuleEffect = { kind: 'propulsion', slots: [], modules: [20] };
const HARDENER: ModuleEffect = { kind: 'shieldHardener', slots: [], modules: [30, 31] };
const HIGH_SLOTS = [10, 10, null, 40];
const EFFECTS = [GUNS, PROPULSION, HARDENER];

describe('effectIsOn', () => {
  it('follows the fit until it is switched', () => {
    const running = { slots: [1], modules: [10, 30] };
    expect(EFFECTS.map((effect) => effectIsOn(effect, running, {}, HIGH_SLOTS))).toEqual([
      true,
      false,
      true,
    ]);
    expect(effectIsOn(GUNS, running, { guns: false }, HIGH_SLOTS)).toBe(false);
    expect(effectIsOn(PROPULSION, running, { propulsion: true }, HIGH_SLOTS)).toBe(true);
  });

  it('reads slot effects by slot, so one type in another slot is not mistaken for it', () => {
    expect(effectIsOn(GUNS, { slots: [5], modules: [10] }, {}, HIGH_SLOTS)).toBe(false);
  });
});

describe('a kind with and without turrets', () => {
  const REPAIR: ModuleEffect = { kind: 'remoteRepair', slots: [0], modules: [10, 40] };

  it('is on for a module without a turret, in a high slot or not', () => {
    expect(effectIsOn(REPAIR, { slots: [3], modules: [40] }, {}, HIGH_SLOTS)).toBe(true);
    expect(effectIsOn(REPAIR, { slots: [1], modules: [10] }, {}, HIGH_SLOTS)).toBe(false);
  });

  it('starts all of it, and keeps only what the fit runs otherwise', () => {
    const running = { slots: [3], modules: [40] };
    expect(previewedModules([REPAIR], running, { remoteRepair: true })).toEqual({
      slots: [0],
      modules: [10, 40],
    });
    expect(previewedModules([REPAIR], running, { guns: true })).toEqual({
      slots: [],
      modules: [40],
    });
  });
});

describe('previewedModules', () => {
  const running = { slots: [1], modules: [10, 30] };

  it('is the fit itself until something is switched', () => {
    expect(previewedModules(EFFECTS, running, {})).toBe(running);
  });

  it('runs a switched-on kind whole, drops a switched-off one, and keeps the rest as fitted', () => {
    expect(previewedModules(EFFECTS, running, { propulsion: true })).toEqual({
      slots: [1],
      modules: [10, 20, 30],
    });
    expect(previewedModules(EFFECTS, running, { guns: true, shieldHardener: false })).toEqual({
      slots: [0, 1],
      modules: [10],
    });
  });
});
