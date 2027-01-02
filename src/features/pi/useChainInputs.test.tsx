import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PiData } from '@/sde/types';
import type { PlanAdvice } from './planAdviceModel';
import { resetChainInputs, useChainInputs } from './useChainInputs';

const basisStub = { key: 'k', hydrated: true, rules: {}, network: {}, podKillsUnavailable: false };
const jumpsBetween = vi.fn(async () => ({ kind: 'known' as const, jumps: 4 }));
vi.mock('@/features/route/jumpBasis', () => ({
  useSharedJumpBasis: () => basisStub,
  jumpsBetween: (...args: unknown[]) => jumpsBetween(...(args as [])),
}));

const pi = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/data/pi.json'), 'utf8')
) as PiData;

const advice = {
  chainColonies: [],
  colonies: [
    { planetId: 1, systemId: 30000001 },
    { planetId: 2, systemId: 30000002 },
    { planetId: 3, systemId: 30000002 },
  ],
  slots: { free: 0 },
  chainBasis: { books: { prices: {}, revenuePrices: {}, salesTaxPct: 4 } },
} as unknown as PlanAdvice;

beforeEach(() => {
  resetChainInputs();
  jumpsBetween.mockClear();
});

describe('useChainInputs', () => {
  it('counts the jumps between colony systems, once for the same systems', async () => {
    const first = renderHook(() => useChainInputs(advice, pi, true));
    expect(first.result.current.key).toBeNull();
    await waitFor(() => expect(first.result.current.key).not.toBeNull());
    const jumps = first.result.current.jumps!;
    expect(jumps(1, 2)).toBe(4);
    expect(jumps(2, 3)).toBe(0);
    expect(jumps(1, 'hub')).toBeNull();
    expect(jumps(1, 9)).toBeNull();
    first.unmount();
    const again = renderHook(() => useChainInputs(advice, pi, true));
    expect(again.result.current.jumps?.(1, 2)).toBe(4);
    expect(jumpsBetween).toHaveBeenCalledTimes(2);
  });

  it('counts each direction apart, since an Ansiblex can be one-way', async () => {
    jumpsBetween.mockImplementation((async (a: number, b: number) => ({
      kind: 'known',
      jumps: a < b ? 4 : 7,
    })) as never);
    const { result } = renderHook(() => useChainInputs(advice, pi, true));
    await waitFor(() => expect(result.current.key).not.toBeNull());
    expect(result.current.jumps!(1, 2)).toBe(4);
    expect(result.current.jumps!(2, 1)).toBe(7);
  });

  it('counts nothing while not asked to', () => {
    const { result } = renderHook(() => useChainInputs(advice, pi, false));
    expect(result.current.key).toBeNull();
    expect(jumpsBetween).not.toHaveBeenCalled();
  });
});
