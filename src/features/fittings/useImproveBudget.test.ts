// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { Fitting } from '@/engine/fittings/types';
import { useImproveBudget } from './useImproveBudget';

const { loadFittingPrice } = vi.hoisted(() => ({ loadFittingPrice: vi.fn() }));
vi.mock('./fittingPrice', async (original) => ({
  ...(await original<typeof import('./fittingPrice')>()),
  loadFittingPrice,
}));

const price = (sell: number, rows: { sellTotal: number | null }[] = [{ sellTotal: sell }]) => ({
  totals: { sell },
  rows,
});

const fit = (name: string, modules = 1): Fitting => ({
  name,
  shipTypeId: 587,
  modules: Array.from({ length: modules }, (_, slotIndex) => ({
    slot: 'low',
    slotIndex,
    typeId: 2048,
    state: 'active',
  })) as Fitting['modules'],
  drones: [],
  cargo: [],
});

function setup(fitting: Fitting, typed: number | null = null) {
  const save = vi.fn();
  const hook = renderHook(
    (props: { fitting: Fitting; typed: number | null; open: boolean }) =>
      useImproveBudget({ ...props, save }),
    { initialProps: { fitting, typed, open: true } }
  );
  return { ...hook, save };
}

beforeEach(() => {
  loadFittingPrice.mockReset();
  loadFittingPrice.mockResolvedValue(price(100_000_000));
});

describe('useImproveBudget', () => {
  it('waits for the price, then starts from it', async () => {
    const { result } = setup(fit('A'));
    expect(result.current.pending).toBe(true);
    await waitFor(() => expect(result.current.pending).toBe(false));
    expect(result.current).toMatchObject({
      iskBudget: 125_000_000,
      searchBudget: 125_000_000,
      source: 'suggested',
      fitPrice: 100_000_000,
      partlyPriced: false,
    });
  });

  it('keeps a typed budget and does not wait for the price', () => {
    loadFittingPrice.mockReturnValue(new Promise(() => {}));
    const { result } = setup(fit('A'), 900_000_000);
    expect(result.current).toMatchObject({
      iskBudget: 900_000_000,
      searchBudget: 900_000_000,
      source: 'typed',
      pending: false,
    });
  });

  it('clearing means no limit for this fit only, and reset goes back', async () => {
    const { result, rerender, save } = setup(fit('A'));
    await waitFor(() => expect(result.current.source).toBe('suggested'));
    await waitFor(() => expect(result.current.iskBudget).toBe(125_000_000));
    act(() => result.current.change(null));
    expect(save).toHaveBeenLastCalledWith(null);
    expect(result.current).toMatchObject({ iskBudget: null, source: 'none' });
    await waitFor(() => expect(result.current.searchBudget).toBeNull());
    rerender({ fitting: fit('B'), typed: null, open: true });
    await waitFor(() => expect(result.current.iskBudget).toBe(125_000_000));
    rerender({ fitting: fit('A'), typed: null, open: true });
    expect(result.current.source).toBe('none');
    act(() => result.current.reset());
    await waitFor(() => expect(result.current.iskBudget).toBe(125_000_000));
  });

  it('holds while swaps are applied, and grows only when the fit outprices it', async () => {
    const { result, rerender } = setup(fit('A'));
    await waitFor(() => expect(result.current.iskBudget).toBe(125_000_000));
    loadFittingPrice.mockResolvedValue(price(120_000_000));
    rerender({ fitting: fit('A', 2), typed: null, open: true });
    await waitFor(() => expect(result.current.fitPrice).toBe(120_000_000));
    expect(result.current.iskBudget).toBe(125_000_000);
    loadFittingPrice.mockResolvedValue(price(200_000_000));
    rerender({ fitting: fit('A', 3), typed: null, open: true });
    await waitFor(() => expect(result.current.iskBudget).toBe(250_000_000));
  });

  it('sets no limit when the price cannot be loaded or no part has one', async () => {
    loadFittingPrice.mockRejectedValue(new Error('offline'));
    const failed = setup(fit('A'));
    await waitFor(() => expect(failed.result.current.pending).toBe(false));
    expect(failed.result.current).toMatchObject({ iskBudget: null, source: 'unpriced' });
    loadFittingPrice.mockResolvedValue(price(0, [{ sellTotal: null }]));
    const unpriced = setup(fit('B'));
    await waitFor(() => expect(unpriced.result.current.pending).toBe(false));
    expect(unpriced.result.current).toMatchObject({ iskBudget: null, source: 'unpriced' });
  });

  it('says when some parts have no price', async () => {
    loadFittingPrice.mockResolvedValue(
      price(100_000_000, [{ sellTotal: 100_000_000 }, { sellTotal: null }])
    );
    const { result } = setup(fit('A'));
    await waitFor(() => expect(result.current.partlyPriced).toBe(true));
    expect(result.current.iskBudget).toBe(125_000_000);
  });

  it('sets no limit on a bare hull, which has no fit price to start from', async () => {
    const { result } = setup(fit('A', 0));
    await waitFor(() => expect(result.current.pending).toBe(false));
    expect(result.current).toMatchObject({ iskBudget: null, source: 'none' });
  });
});
