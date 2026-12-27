import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@/i18n';
import { LossSummary as Summary } from './LossSummary';
import { JITA_PRICING, useLossPrices, type LossPricing } from './useLossPrices';
import { useMarketHub } from '@/features/market/hub';
import type { KillmailDetail } from '@/lib/zkillboard';
import { formatUtcDay } from '@/lib/timestamp';
import { getTradeHub } from '@/market/hubs';

const prices = vi.hoisted(() => vi.fn());
const stored = vi.hoisted(() => vi.fn());

vi.mock('@/market/prices', () => ({ getHubPrices: prices }));
vi.mock('@/features/market/marketOpenPrices', () => ({ loadStoredOpenPrices: stored }));
vi.mock('@/features/abyssal/mutaplasmidData', () => ({ useMutaplasmidLookup: () => null }));
vi.mock('@/sde/loadSde', () => ({
  loadTypes: () => Promise.resolve({ 3: { name: 'Rifter Plate' }, 4: { name: 'Hail S' } }),
}));
vi.mock('@/features/character/wallet', () => ({ loadWalletJournal: vi.fn(async () => null) }));

const detail = {
  time: '2026-10-01T10:30:00Z',
  victim: { ship_type_id: 587, items: [] },
  victimParty: null,
} as unknown as KillmailDetail;

function LossSummary({
  detail,
  zkbValue,
  pricing = JITA_PRICING,
}: {
  detail: KillmailDetail;
  zkbValue: number | null;
  pricing?: LossPricing;
}) {
  const pricesLoad = useLossPrices(detail, pricing);
  return <Summary {...{ detail, zkbValue, pricing, pricesLoad }} />;
}

const JITA = 60003760;

function storedSell(date: string, sell: number) {
  return { stations: new Map([[JITA, { dates: [date], buy: [null], sell: [sell] }]]) };
}

beforeEach(() => {
  stored.mockReset();
  stored.mockResolvedValue(null);
  prices.mockReset();
  prices.mockResolvedValue(new Map([[587, { sellMin: 1_000_000 }]]));
});

describe('LossSummary', () => {
  it('prices at Jita whatever the Settings hub is, and does not refetch when it changes', async () => {
    useMarketHub.setState({ value: 'amarr' });
    render(<LossSummary detail={detail} zkbValue={null} />);
    expect(await screen.findByText('What it cost, at Jita buy-now prices')).toBeTruthy();
    expect(prices).toHaveBeenCalledTimes(1);
    expect(prices.mock.calls[0][0].id).toBe('jita');

    useMarketHub.setState({ value: 'hek' });
    await screen.findByText('What it cost, at Jita buy-now prices');
    expect(prices).toHaveBeenCalledTimes(1);
  });

  it('names the items the hub has no price for', async () => {
    const items = [3, 4].map((item_type_id) => ({ item_type_id, flag: 5, quantity_dropped: 1 }));
    render(
      <LossSummary
        detail={{ ...detail, victim: { ship_type_id: 587, items } } as unknown as KillmailDetail}
        zkbValue={null}
      />
    );
    expect(
      await screen.findByText(
        'Rifter Plate and Hail S have no buy-now price here and count as zero.'
      )
    ).toBeTruthy();
  });

  it('prices at the hub and Price Percent a caller passes', async () => {
    render(
      <LossSummary
        detail={detail}
        zkbValue={null}
        pricing={{ hub: getTradeHub('amarr')!, percent: 50 }}
      />
    );
    expect(await screen.findByText('What it cost, at 50% of Amarr buy-now prices')).toBeTruthy();
    expect(prices.mock.calls[0][0].id).toBe('amarr');
    expect(screen.getAllByText('500,000').length).toBeGreaterThan(0);
  });

  it("prices the loss at the end of the day it happened, not at today's offers", async () => {
    stored.mockResolvedValue(storedSell('2026-10-01', 700_000));
    render(<LossSummary detail={detail} zkbValue={null} />);
    expect((await screen.findAllByText('700,000')).length).toBeGreaterThan(0);
    expect(screen.getByText(/^Prices from the end of .*2026.*, EVE time\.$/)).toBeTruthy();
    expect(prices).not.toHaveBeenCalled();
  });

  it("uses today's price only for items with no stored one, and says so", async () => {
    const items = [{ item_type_id: 3, flag: 5, quantity_dropped: 2 }];
    stored.mockImplementation(async (typeId: number) =>
      typeId === 587 ? storedSell('2026-10-01', 700_000) : null
    );
    prices.mockResolvedValue(new Map([[3, { sellMin: 10_000 }]]));
    render(
      <LossSummary
        detail={{ ...detail, victim: { ship_type_id: 587, items } } as unknown as KillmailDetail}
        zkbValue={null}
      />
    );
    expect(await screen.findByText('720,000')).toBeTruthy();
    expect(prices.mock.calls[0][1]).toEqual([3]);
    expect(screen.getByText(/Some items use today's price\./)).toBeTruthy();
  });

  it("says so when every item is at today's price", async () => {
    render(<LossSummary detail={detail} zkbValue={null} />);
    expect(await screen.findByText(/^Today's prices\./)).toBeTruthy();
  });

  it('names the newest day when items were last saved on different days', async () => {
    const items = [{ item_type_id: 3, flag: 5, quantity_dropped: 1 }];
    stored.mockImplementation(async (typeId: number) =>
      typeId === 587 ? storedSell('2026-10-01', 700_000) : storedSell('2026-09-20', 5_000)
    );
    render(
      <LossSummary
        detail={{ ...detail, victim: { ship_type_id: 587, items } } as unknown as KillmailDetail}
        zkbValue={null}
      />
    );
    expect((await screen.findByText(/^Prices from the end of/)).textContent).toContain(
      formatUtcDay('2026-10-01')
    );
  });

  it('shows the failure, not a low total, when the missing prices cannot be read', async () => {
    const items = [{ item_type_id: 3, flag: 5, quantity_dropped: 1 }];
    stored.mockImplementation(async (typeId: number) =>
      typeId === 587 ? storedSell('2026-10-01', 700_000) : null
    );
    prices.mockRejectedValue(new Error('down'));
    render(
      <LossSummary
        detail={{ ...detail, victim: { ship_type_id: 587, items } } as unknown as KillmailDetail}
        zkbValue={null}
      />
    );
    expect(await screen.findByText(/couldn't be loaded/)).toBeTruthy();
    expect(screen.queryByText('700,000')).toBeNull();
  });

  it("scales the day's price by the Price Percent", async () => {
    stored.mockResolvedValue(storedSell('2026-10-01', 700_000));
    render(
      <LossSummary detail={detail} zkbValue={null} pricing={{ ...JITA_PRICING, percent: 50 }} />
    );
    expect((await screen.findAllByText('350,000')).length).toBeGreaterThan(0);
  });
});
