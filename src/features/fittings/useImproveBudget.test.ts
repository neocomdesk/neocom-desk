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

interface BudgetProps {
  fitting: Fitting;
  fitId?: number;
  typed: number | null;
  open: boolean;
}

function setup(fitting: Fitting, typed: number | null = null) {
  const save = vi.fn();
  const hook = renderHook((props: BudgetProps) => useImproveBudget({ fitId: 1, ...props, save }), {
    initialProps: { fitting, typed, open: true } as BudgetProps,
  });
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
      search: { iskBudget: 125_000_000, budgetSuggested: true },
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
      search: { iskBudget: 900_000_000, budgetSuggested: false },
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
    expect(result.current.search).toEqual({ iskBudget: 125_000_000, budgetSuggested: true });
    await waitFor(() => expect(result.current.search.iskBudget).toBeNull());
    rerender({ fitting: fit('A'), fitId: 2, typed: null, open: true });
    await waitFor(() => expect(result.current.iskBudget).toBe(125_000_000));
    rerender({ fitting: fit('A'), fitId: 1, typed: null, open: true });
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

  it('starts over for another fit of the same hull and name, however much cheaper', async () => {
    loadFittingPrice.mockResolvedValue(price(4_000_000_000));
    const { result, rerender } = setup(fit('Vexor'));
    await waitFor(() => expect(result.current.iskBudget).toBe(5_000_000_000));
    loadFittingPrice.mockResolvedValue(price(100_000_000));
    rerender({ fitting: fit('Vexor'), fitId: 2, typed: null, open: true });
    await waitFor(() => expect(result.current.iskBudget).toBe(125_000_000));
  });

  it('waits for the new price once a bare hull gets its first module', async () => {
    const { result, rerender } = setup(fit('A', 0));
    await waitFor(() => expect(result.current.fitPrice).toBe(100_000_000));
    loadFittingPrice.mockResolvedValue(price(110_000_000));
    rerender({ fitting: fit('A', 1), typed: null, open: true });
    expect(result.current).toMatchObject({ pending: true, iskBudget: null });
    await waitFor(() => expect(result.current.iskBudget).toBe(138_000_000));
  });
});
