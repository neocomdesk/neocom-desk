// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlacedModule } from '@/engine/fittings/moduleEffects';
import { useToggledModules } from './useToggledModules';

const GUN: PlacedModule = { slot: 'high', slotIndex: 0, typeId: 10 };
const BOOSTER: PlacedModule = { slot: 'medium', slotIndex: 0, typeId: 20 };
const BURST: PlacedModule = { slot: 'high', slotIndex: 1, typeId: 30 };
const secondsOf = (typeId: number) => (typeId === BURST.typeId ? 17 : 12);
const NOTHING = { highSlots: [], modules: [] };

function opened(active: PlacedModule[]) {
  const view = renderHook(useToggledModules, {
    initialProps: { active, edited: false, settled: true, secondsOf },
  });
  return {
    playing: () => view.result.current,
    unmount: view.unmount,
    edit: (next: PlacedModule[], settled = true) =>
      view.rerender({ active: next, edited: true, settled, secondsOf }),
    load: (next: PlacedModule[], settled = true) =>
      view.rerender({ active: next, edited: false, settled, secondsOf }),
  };
}

const pass = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000));

describe('useToggledModules', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('plays nothing for a fit that opens, however late its figures arrive', () => {
    const fit = opened([GUN]);
    expect(fit.playing()).toEqual(NOTHING);
    fit.load([GUN, BOOSTER], false);
    fit.load([GUN], true);
    fit.load([GUN, BOOSTER]);
    expect(fit.playing()).toEqual(NOTHING);
  });

  it('plays a module that is switched on for its time, then rests', () => {
    const fit = opened([GUN]);
    fit.edit([GUN, BOOSTER]);
    expect(fit.playing()).toEqual({ highSlots: [], modules: [20] });
    pass(11.9);
    expect(fit.playing().modules).toEqual([20]);
    pass(0.2);
    expect(fit.playing()).toEqual(NOTHING);
    fit.edit([BOOSTER]);
    expect(fit.playing()).toEqual(NOTHING);
  });

  it('stops at once when it is switched off, and plays its full time when switched on again', () => {
    const fit = opened([]);
    fit.edit([GUN]);
    pass(8);
    fit.edit([], false);
    expect(fit.playing()).toEqual(NOTHING);
    fit.edit([GUN]);
    pass(8);
    expect(fit.playing()).toEqual({ highSlots: [0], modules: [10] });
    pass(4.1);
    expect(fit.playing()).toEqual(NOTHING);
  });

  it('times each module on its own', () => {
    const fit = opened([]);
    fit.edit([BURST]);
    pass(4);
    fit.edit([BURST, BOOSTER]);
    expect(fit.playing().modules).toEqual([30, 20]);
    pass(12.1);
    expect(fit.playing()).toEqual({ highSlots: [1], modules: [30] });
    pass(1);
    expect(fit.playing()).toEqual(NOTHING);
  });

  it('waits for the figures, so a module that cannot run never flashes', () => {
    const fit = opened([GUN]);
    fit.edit([GUN, BOOSTER], false);
    expect(fit.playing()).toEqual(NOTHING);
    fit.edit([GUN], true);
    expect(fit.playing()).toEqual(NOTHING);
    fit.edit([GUN, BOOSTER], false);
    fit.edit([GUN, BOOSTER], true);
    expect(fit.playing().modules).toEqual([20]);
  });

  it('does not play a module that only moved', () => {
    const fit = opened([GUN]);
    const moved = { ...GUN, slotIndex: 3 };
    fit.edit([moved], false);
    fit.edit([moved], true);
    expect(fit.playing()).toEqual(NOTHING);
  });

  it('goes quiet when a step back or another fit comes in', () => {
    const fit = opened([]);
    fit.edit([GUN]);
    fit.load([GUN, BOOSTER]);
    expect(fit.playing()).toEqual(NOTHING);
  });

  it('leaves no timer behind', () => {
    const fit = opened([]);
    fit.edit([GUN]);
    fit.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
