import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { DEFAULT_TRADE_HUB } from '@/market/hubs';
import type { LoyaltyOfferRow } from './offerRows';
import type { CurrencyPlanView, LpPlanView } from './useSpendPlan';

const loadLiveBooks = vi.fn();
vi.mock('@/features/market/liveBooks', () => ({
  loadLiveBooks: (...args: unknown[]) => loadLiveBooks(...args),
}));
vi.mock('@/features/market/hubJumps', () => ({ loadHubJumps: () => Promise.resolve(undefined) }));
vi.mock('@/features/character/wallet', () => ({
  loadWalletBalance: () => Promise.resolve({ data: 5_000_000 }),
}));
vi.mock('./marketLpValue', () => ({ loadMarketLpValue: () => Promise.resolve(null) }));

const { useSpendPlan, spendCandidates, activeCharacterTurnIns, SPEND_PLAN_CANDIDATES } =
  await import('./useSpendPlan');

function offerRow(id: number, iskPerLp: number | null, over: Partial<LoyaltyOfferRow> = {}) {
  return {
    offer: {
      offer_id: id,
      type_id: 600 + id,
      lp_cost: 100,
      isk_cost: 0,
      quantity: 1,
      required_items: [],
    },
    itemName: `Item ${id}`,
    isBlueprint: false,
    productTypeId: null,
    productName: null,
    build: null,
    requiredItems: [],
    revenueCheck: null,
    currency: null,
    profit: { iskPerLp },
    ...over,
  } as unknown as LoyaltyOfferRow;
}

afterEach(() => loadLiveBooks.mockReset());

const instantOf = (rows: readonly LoyaltyOfferRow[]) =>
  new Map(rows.map((row) => [row.offer.offer_id, row.profit.iskPerLp]));

describe('spendCandidates', () => {
  it('takes the best offers by instant ISK/LP, leaving unranked ones out', () => {
    const rows = [
      offerRow(1, 500),
      offerRow(2, null),
      ...Array.from({ length: 12 }, (_, i) => offerRow(10 + i, 1000 + i)),
    ];
    const picked = spendCandidates(rows, null, instantOf(rows));
    expect(picked).toHaveLength(SPEND_PLAN_CANDIDATES);
    expect(picked[0]!.candidate).toMatchObject({ offerId: 21, outputTypeId: 621, outputUnits: 1 });
    expect(picked.map((p) => p.candidate.offerId)).not.toContain(2);
    expect(picked.map((p) => p.candidate.offerId)).not.toContain(1);
  });

  it('ranks on the instant basis, not the table’s listing basis', () => {
    const rows = [offerRow(1, 3_000), offerRow(2, 2_000), offerRow(3, 2_500)];
    const instant = new Map<number, number | null>([
      [1, 500],
      [2, 1_900],
      [3, null],
    ]);
    const picked = spendCandidates(rows, null, instant);
    expect(picked.map((p) => p.candidate.offerId)).toEqual([2, 1]);
  });
});

describe('activeCharacterTurnIns', () => {
  const stack = (item_id: number, type_id: number, quantity: number, location_id: number) => ({
    item_id,
    type_id,
    quantity,
    location_id,
    location_type: 'station' as const,
    location_flag: 'Hangar',
    is_singleton: false,
  });
  const sources = [
    { characterId: 1, assets: [stack(1, 34, 10, 60003760), stack(2, 34, 5, 60008494)] },
    { characterId: 2, assets: [stack(3, 34, 100, 60003760)] },
    { characterId: 1, corporationId: 98000001, assets: [stack(4, 34, 1000, 60003760)] },
  ];

  it("counts only the active Character's own stock, never an alt's or the corporation's", () => {
    const { owned, placements } = activeCharacterTurnIns(sources, 1, new Set([34]));
    expect(owned.get(34)).toBe(15);
    expect(
      placements
        .get(34)
        ?.map((p) => p.locationId)
        .sort()
    ).toEqual([60003760, 60008494]);
  });

  it('counts nothing with no active Character', () => {
    expect(activeCharacterTurnIns(sources, null, new Set([34])).owned.size).toBe(0);
  });
});

describe('useSpendPlan', () => {
  const args = {
    corporationId: 1000125,
    rows: [offerRow(1, 900)],
    instantRate: new Map([[1, 900]]),
    listRate: new Map([[1, 900]]),
    catalog: null,
    hub: DEFAULT_TRADE_HUB,
    skills: {},
    standing: undefined,
    playerLp: 1_000,
    ownedStock: { sources: [], characterNames: new Map(), incompleteCharacters: [] },
    activeCharacterId: 90000001,
    useOwn: false,
    currency: false,
  };

  it('reads no book until the plan is asked for', async () => {
    loadLiveBooks.mockImplementation(
      (
        requests: { hub: unknown; typeId: number }[],
        onSettled: (r: unknown, b: unknown) => void
      ) => {
        for (const request of requests) {
          onSettled(request, {
            fetchedAt: 0,
            orders: [
              {
                order_id: 1,
                is_buy_order: true,
                location_id: DEFAULT_TRADE_HUB.stationId,
                system_id: DEFAULT_TRADE_HUB.systemId,
                price: 100_000,
                volume_remain: 3,
                range: 'station',
              },
            ],
          });
        }
        return Promise.resolve();
      }
    );
    const { result } = renderHook(() => useSpendPlan(args));
    expect(result.current.open).toBe(false);
    expect(result.current.plan.status).toBe('idle');
    expect(loadLiveBooks).not.toHaveBeenCalled();

    act(() => result.current.run());
    await waitFor(() => expect(result.current.plan.status).toBe('ready'));
    expect(loadLiveBooks).toHaveBeenCalledTimes(1);
    const view = result.current.plan.data as LpPlanView;
    expect(view.walletBalance).toBe(5_000_000);
    expect(view.result.rows).toEqual([expect.objectContaining({ offerId: 1, redemptions: 3 })]);

    expect(view.candidates).toBe(1);

    act(() => result.current.close());
    expect(result.current.open).toBe(false);
  });

  it('closes an open plan when the active character or hub changes', () => {
    loadLiveBooks.mockReturnValue(new Promise(() => {}));
    const { result, rerender } = renderHook((props) => useSpendPlan(props), {
      initialProps: args,
    });
    act(() => result.current.run());
    expect(result.current.open).toBe(true);
    rerender({ ...args, activeCharacterId: 90000002 });
    expect(result.current.open).toBe(false);

    act(() => result.current.run());
    expect(result.current.open).toBe(true);
    rerender({ ...args, activeCharacterId: 90000002, hub: { ...args.hub, id: 'amarr' as const } });
    expect(result.current.open).toBe(false);
  });
});

describe('useSpendPlan in a store paid in its own currency', () => {
  const CURRENCY = 98839;
  const paid = offerRow(1, null, {
    offer: {
      offer_id: 1,
      type_id: 601,
      lp_cost: 0,
      isk_cost: 0,
      quantity: 1,
      required_items: [{ type_id: CURRENCY, quantity: 100 }],
    },
    requiredItems: [{ typeId: CURRENCY, name: 'Cryonic', quantity: 100, unitPrice: 1_000 }],
    currency: {
      item: { typeId: CURRENCY, name: 'Cryonic', quantity: 100, unitPrice: 1_000 },
      worth: 5_000,
    },
  } as Partial<LoyaltyOfferRow>);

  const order = (typeId: number, price: number, volume: number) => ({
    order_id: typeId,
    is_buy_order: true,
    location_id: DEFAULT_TRADE_HUB.stationId,
    system_id: DEFAULT_TRADE_HUB.systemId,
    price,
    volume_remain: volume,
    range: 'station',
  });

  it('spends what the active character holds and leaves the rest to sell', async () => {
    loadLiveBooks.mockImplementation(
      (requests: { typeId: number }[], onSettled: (r: unknown, b: unknown) => void) => {
        for (const request of requests)
          onSettled(request, {
            fetchedAt: 0,
            orders: [
              request.typeId === CURRENCY
                ? order(CURRENCY, 1_000, 10_000)
                : order(request.typeId, 500_000, 10),
            ],
          });
        return Promise.resolve();
      }
    );
    const args = {
      corporationId: 1000513,
      rows: [{ ...paid, sellsPerDay: 0.15 }],
      instantRate: new Map([[1, 5_000]]),
      listRate: new Map([[1, 5_000]]),
      catalog: null,
      hub: DEFAULT_TRADE_HUB,
      skills: {},
      standing: undefined,
      playerLp: 0,
      ownedStock: {
        sources: [
          {
            characterId: 90000001,
            assets: [
              {
                item_id: 1,
                type_id: CURRENCY,
                quantity: 250,
                location_id: 60003760,
                location_flag: 'Hangar',
                location_type: 'station' as const,
                is_singleton: false,
              },
            ],
          },
        ],
        characterNames: new Map(),
        incompleteCharacters: [],
      },
      activeCharacterId: 90000001,
      useOwn: false,
      currency: true,
    };
    const { result } = renderHook(() => useSpendPlan(args));

    act(() => result.current.run());
    await waitFor(() => expect(result.current.plan.status).toBe('ready'));

    const [currency] = (result.current.plan.data as CurrencyPlanView).currencies;
    expect(currency).toMatchObject({ typeId: CURRENCY, held: 250 });
    expect(currency!.result.rows).toEqual([
      expect.objectContaining({ offerId: 1, redemptions: 2, lpSpent: 200 }),
    ]);
    expect(currency!.result.lpLeft).toBe(50);
    expect(currency!.sale.units).toBe(250);
    expect(currency!.leftValue).toBeGreaterThan(0);
    expect(currency!.leftValue).toBeLessThanOrEqual(50 * 1_000);

    loadLiveBooks.mockImplementation(
      (requests: { typeId: number }[], onSettled: (r: unknown, b: unknown) => void) => {
        for (const request of requests)
          onSettled(request, {
            fetchedAt: 0,
            orders: [
              {
                ...order(request.typeId, request.typeId === CURRENCY ? 1_000 : 900_000, 10),
                is_buy_order: false,
              },
              order(request.typeId, 1_000, 10_000),
            ],
          });
        return Promise.resolve();
      }
    );
    act(() => result.current.setMode('list'));
    await waitFor(() => expect(result.current.plan.status).toBe('ready'));

    const [listed] = (result.current.plan.data as CurrencyPlanView).currencies;
    expect(listed!.result.totals.revenue).toBe(900_000);
    expect(listed!.result.lpLeft).toBe(150);
  });
});
