import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import type { HaulLeg } from '@/engine/route/haulPlan';
import { useHaulLegRows } from './useHaulLegRows';

const basis = vi.hoisted(() => ({
  current: { key: 'mine', hydrated: true, rules: {}, network: {} },
}));
const route = vi.hoisted(() => vi.fn(async () => ({ kind: 'none' })));
vi.mock('@/features/route/jumpBasis', () => ({ useSharedJumpBasis: () => basis.current }));
vi.mock('@/features/route/localRoute', () => ({ findLocalRoute: route }));
vi.mock('@/features/route/routeSafetyData', () => ({
  loadSystemActivity: async () => ({ kills: new Map(), jumps: new Map() }),
}));
vi.mock('@/sde/solarSystems', () => ({ loadSolarSystemsById: async () => new Map() }));

const legs = [{ id: 1, from: { systemId: 30000001 }, to: { systemId: 30000002 } }] as HaulLeg[];

describe('useHaulLegRows', () => {
  it('counts again when the Jump Basis changes, as it does with the Character', async () => {
    const hook = renderHook(() => useHaulLegRows(legs));
    await waitFor(() => expect(hook.result.current.size).toBe(1));
    expect(route).toHaveBeenCalledTimes(1);
    basis.current = { ...basis.current, key: 'alt' };
    hook.rerender();
    await waitFor(() => expect(route).toHaveBeenCalledTimes(2));
  });
});
