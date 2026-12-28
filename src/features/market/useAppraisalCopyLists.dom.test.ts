import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { buildAppraisal, type AppraisalItem } from '@/engine/market/appraisal';
import { ZERO_STANDINGS } from '@/engine/market/standings';
import { configureClipboard } from '@/lib/clipboard';
import type { AppraisalOutcome } from './appraisalData';
import { useAppraisalCopyLists } from './useAppraisalCopyLists';

function outcome(item: Partial<AppraisalItem>): AppraisalOutcome {
  return {
    appraisal: buildAppraisal(
      [{ typeId: 1, name: 'Tritanium', quantity: 1, buy: 1, sell: 1_000, ...item }],
      100
    ),
    unmatched: [],
    implantBonusPct: 0,
    refinesOreOrIce: false,
    accountingLevel: null,
    brokerRelationsLevel: null,
    pricesUnreachable: false,
  };
}

describe('useAppraisalCopyLists with live prices', () => {
  it('copies the settled live price, not the cached row on screen', async () => {
    const write = vi.fn(async () => {});
    configureClipboard(write);
    const cached = outcome({ priceState: 'cached', sell: 1_000 });
    const live = outcome({ priceState: 'live', sell: 800 });
    const { result } = renderHook(() =>
      useAppraisalCopyLists({
        result: cached,
        owned: null,
        standing: ZERO_STANDINGS,
        pricePercent: 100,
        settleLive: async () => live,
      })
    );

    await act(async () => result.current.handleCopy('list'));

    expect(write).toHaveBeenCalledWith('Tritanium\t799.90');
  });

  it('copies one tick under a rival and the same price when the pilot is cheapest', async () => {
    const write = vi.fn(async () => {});
    configureClipboard(write);
    const own = outcome({ priceState: 'live', sell: 800, sellIsOwn: true });
    const { result } = renderHook(() =>
      useAppraisalCopyLists({
        result: own,
        owned: null,
        standing: ZERO_STANDINGS,
        pricePercent: 100,
        settleLive: async () => own,
      })
    );
    await act(async () => result.current.handleCopy('list'));
    expect(write).toHaveBeenCalledWith('Tritanium\t800');
  });
  it('marks the copy pending while waiting for live prices and ignores a repeat click', async () => {
    const write = vi.fn(async () => {});
    configureClipboard(write);
    const cached = outcome({ priceState: 'cached', sell: 1_000 });
    const live = outcome({ priceState: 'live', sell: 800 });
    let release: (value: AppraisalOutcome) => void = () => {};
    const settleLive = vi.fn(() => new Promise<AppraisalOutcome>((resolve) => (release = resolve)));
    const { result } = renderHook(() =>
      useAppraisalCopyLists({
        result: cached,
        owned: null,
        standing: ZERO_STANDINGS,
        pricePercent: 100,
        settleLive,
      })
    );

    let first: Promise<boolean> = Promise.resolve(false);
    act(() => {
      first = result.current.handleCopy('list');
    });
    expect(result.current.pending).toBe('list');
    await act(async () => result.current.handleCopy('sellNow'));
    expect(settleLive).toHaveBeenCalledTimes(1);

    await act(async () => {
      release(live);
      await first;
    });
    expect(result.current.pending).toBeNull();
    expect(write).toHaveBeenCalledTimes(1);
    expect(result.current.copied?.list).toBe('list');
  });
});

const REFINABLE: AppraisalItem['refine'] = {
  valueAtFullPrice: 200_000,
  pricedAll: true,
  unitsLeftOver: 0,
  sellValueAtFullPrice: 300_000,
  sellPricedAll: true,
  detail: {
    portionSize: 100,
    materials: [{ typeId: 37, quantity: 100 }],
    efficiency: 1,
    materialPrices: { 37: 200 },
    materialSellPrices: { 37: 300 },
  },
};

const NAMES = new Map([[37, 'Isogen']]);

async function copied(items: AppraisalItem[], list: 'list' | 'sellNow'): Promise<string> {
  const write = vi.fn<(text: string) => Promise<void>>(async () => {});
  configureClipboard(write);
  const appraised = { ...outcome({}), appraisal: buildAppraisal(items, 100) };
  const { result } = renderHook(() =>
    useAppraisalCopyLists({
      result: appraised,
      owned: null,
      mineralNames: NAMES,
      standing: ZERO_STANDINGS,
      pricePercent: 100,
      settleLive: async () => appraised,
    })
  );
  await act(async () => result.current.handleCopy(list));
  return write.mock.calls[0]?.[0] ?? '';
}

const ORE: AppraisalItem = {
  typeId: 1,
  name: 'Compressed Omber',
  quantity: 1_000,
  buy: 100,
  sell: 150,
  refine: REFINABLE,
};

describe('useAppraisalCopyLists and reprocessed minerals', () => {
  it('prices the minerals it lists in the sell order list', async () => {
    expect(await copied([ORE], 'list')).toContain('Isogen\t299');
  });

  it('adds sell-now minerals to the same type already sold now', async () => {
    const pasted = { typeId: 37, name: 'Isogen', quantity: 500, buy: 200, sell: null };
    const unlistable = {
      ...ORE,
      refine: { ...REFINABLE, sellValueAtFullPrice: undefined, sellPricedAll: undefined },
    };
    expect(await copied([pasted, unlistable], 'sellNow')).toMatch(/^Isogen\D+1500$/);
  });
});
