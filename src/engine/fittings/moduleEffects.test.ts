import { describe, expect, it } from 'vitest';
import { effectIsOn, previewedModules, runningModules, type ModuleEffect } from './moduleEffects';
import type { FittingItemState, FittingSlotKind } from './types';

const CLOAK = 11578;
const isCloak = (typeId: number) => typeId === CLOAK;
const fitted = (
  slot: FittingSlotKind,
  slotIndex: number,
  typeId: number,
  state: FittingItemState = 'active'
) => ({ slot, slotIndex, typeId, state });

describe('runningModules', () => {
  it('lists the active and overheated modules, and the high slots they sit in', () => {
    const running = runningModules(
      [
        fitted('high', 0, 10),
        fitted('high', 1, 10, 'online'),
        fitted('high', 2, 11, 'overload'),
        fitted('medium', 0, 20),
        fitted('medium', 1, 21, 'offline'),
      ],
      isCloak
    );
    expect(running).toEqual({ highSlots: [0, 2], modules: [10, 11, 20] });
  });

  it('names a module type once', () => {
    const running = runningModules([fitted('medium', 0, 20), fitted('medium', 1, 20)], isCloak);
    expect(running.modules).toEqual([20]);
  });

  it('leaves out a high slot no hull has', () => {
    expect(runningModules([fitted('high', 900, 10)], isCloak).highSlots).toEqual([]);
  });

  it('holds a cloak back while anything else runs, and shows it once nothing does', () => {
    const cloak = fitted('high', 1, CLOAK);
    expect(runningModules([cloak, fitted('medium', 0, 20)], isCloak)).toEqual({
      highSlots: [],
      modules: [20],
    });
    expect(runningModules([cloak, fitted('medium', 0, 20, 'online')], isCloak)).toEqual({
      highSlots: [1],
      modules: [CLOAK],
    });
  });
});

const GUNS: ModuleEffect = { kind: 'guns', highSlots: [0, 1], modules: [10] };
const PROPULSION: ModuleEffect = { kind: 'propulsion', highSlots: [], modules: [20] };
const HARDENER: ModuleEffect = { kind: 'shieldHardener', highSlots: [], modules: [30, 31] };
const EFFECTS = [GUNS, PROPULSION, HARDENER];

describe('effectIsOn', () => {
  it('follows the fit until it is switched', () => {
    const running = { highSlots: [1], modules: [10, 30] };
    expect(EFFECTS.map((effect) => effectIsOn(effect, running, {}))).toEqual([true, false, true]);
    expect(effectIsOn(GUNS, running, { guns: false })).toBe(false);
    expect(effectIsOn(PROPULSION, running, { propulsion: true })).toBe(true);
  });

  it('reads slot effects by slot, so one type in another slot is not mistaken for it', () => {
    expect(effectIsOn(GUNS, { highSlots: [5], modules: [10] }, {})).toBe(false);
  });
});

describe('previewedModules', () => {
  const running = { highSlots: [1], modules: [10, 30] };

  it('is the fit itself until something is switched', () => {
    expect(previewedModules(EFFECTS, running, {})).toBe(running);
  });

  it('runs a switched-on kind whole, drops a switched-off one, and keeps the rest as fitted', () => {
    expect(previewedModules(EFFECTS, running, { propulsion: true })).toEqual({
      highSlots: [1],
      modules: [10, 20, 30],
    });
    expect(previewedModules(EFFECTS, running, { guns: true, shieldHardener: false })).toEqual({
      highSlots: [0, 1],
      modules: [10],
    });
  });
});
