import { describe, it, expect } from 'vitest';
import type { Attributes } from '@/engine/types';
import {
  canApply,
  markerDraft,
  markerScopes,
  simulationChange,
  wholePlanDraft,
} from './simulation';

const attrs = (perception: number, willpower: number): Attributes => ({
  intelligence: 17,
  memory: 17,
  perception,
  willpower,
  charisma: 17,
});
const implants: Attributes = {
  intelligence: 0,
  memory: 0,
  perception: 3,
  willpower: 0,
  charisma: 0,
};
const plan = { entries: [{ skillTypeID: 1, targetLevel: 1 }], markers: [1] };
const whole = wholePlanDraft(attrs(27, 21), implants, null, 0);

describe('simulationChange', () => {
  it('writes only what changed when applying to the whole plan', () => {
    const next = { ...whole, implants: { ...implants, willpower: 3 } };
    expect(simulationChange(plan, null, next, whole, implants, 0)).toEqual({
      patch: { whatIfImplants: { kind: 'custom', bonuses: next.implants } },
    });
  });

  it('replaces the Remap Markers with one at the start on a whole-plan remap', () => {
    const next = { ...whole, attributes: attrs(21, 27), bonus: 3, days: 2 };
    expect(simulationChange(plan, null, next, whole, implants, 1000)).toEqual({
      patch: { markers: [0], markerAttributes: [attrs(21, 27)] },
      accelerator: { bonus: 3, expiresAt: 1000 + 2 * 86_400_000 },
    });
  });

  it('keeps implants and the accelerator on the marker itself', () => {
    const initial = markerDraft(attrs(27, 21), implants);
    const { patch } = simulationChange(
      plan,
      0,
      { ...initial, bonus: 3, days: 7 },
      initial,
      implants,
      0
    );
    expect(patch.markerAttributes).toEqual([
      { ...attrs(27, 21), accelerator: { bonus: 3, days: 7 } },
    ]);
    expect(markerDraft(patch.markerAttributes![0]!, attributesZero).bonus).toBe(3);
  });
});

const attributesZero: Attributes = {
  intelligence: 0,
  memory: 0,
  perception: 0,
  willpower: 0,
  charisma: 0,
};

describe('canApply', () => {
  it('needs a change, and a legal sheet when the stats change', () => {
    expect(canApply(whole, whole, null)).toBe(false);
    expect(canApply({ ...whole, bonus: 3 }, whole, null)).toBe(true);
    expect(canApply({ ...whole, attributes: attrs(26, 21) }, whole, null)).toBe(false);
  });
});

describe('simulationChange, expiry and marker overrides', () => {
  const running = { id: '1', characterId: 1, bonus: 3, expiresAt: 7_200_000, updatedAt: 0 };
  const boosted = wholePlanDraft(attrs(27, 21), implants, running, 0);

  it('keeps a running accelerator’s end when only its bonus changes', () => {
    const change = simulationChange(plan, null, { ...boosted, bonus: 6 }, boosted, implants, 0);
    expect(change.accelerator).toEqual({ bonus: 6, expiresAt: 7_200_000 });
  });

  it('drops a marker’s own implants when the whole plan’s change', () => {
    const marked = { ...plan, markerAttributes: [{ ...attrs(27, 21), implants: attributesZero }] };
    const next = { ...whole, implants: { ...implants, willpower: 3 } };
    const { patch } = simulationChange(marked, null, next, whole, implants, 0);
    expect(patch.markerAttributes).toEqual([attrs(27, 21)]);
  });
});

describe('markerScopes', () => {
  it('leaves out a marker that owns no steps, unless it is the one opened', () => {
    expect(markerScopes([1, 1, 3], 3, null)).toEqual([0]);
    expect(markerScopes([1, 1, 3], 3, 2)).toEqual([0, 2]);
  });
});
