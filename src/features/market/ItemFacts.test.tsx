import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import '@/i18n';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { utcDay } from '@/engine/localDay';
import { historyPoint } from '@/engine/market/__fixtures__/priceHistory';
import { ItemFacts } from './ItemFacts';
import { loadPriceHistory } from './priceHistory';

vi.mock('./priceHistory', () => ({ loadPriceHistory: vi.fn() }));

afterEach(cleanup);

function tradedDays(count: number, latest: number) {
  return Array.from({ length: count }, (_, i) =>
    historyPoint({
      date: utcDay(Date.now() - (count - i) * DAY_MS),
      average: i === count - 1 ? latest : 100,
      volume: 300,
    })
  );
}

const freshSells = [100, 101, 102].map((price) => ({
  price,
  volume_remain: 100,
  issued: new Date(Date.now() - HOUR_MS).toISOString(),
}));

function serve(points: ReturnType<typeof tradedDays>) {
  vi.mocked(loadPriceHistory).mockResolvedValue({ points, fetchedAt: Date.now() });
}

describe('ItemFacts', () => {
  it('lists the price, price war and days of stock facts', async () => {
    serve(tradedDays(60, 130));
    render(<ItemFacts regionId={1} typeId={34} sellOrders={freshSells} atStation />);
    expect(await screen.findByText('Price 30% above 90-day median')).toBeInTheDocument();
    expect(
      screen.getByText('Price war: 3 of the 3 cheapest sell orders listed or re-priced in 6 h')
    ).toBeInTheDocument();
    expect(screen.getByText('Days of stock: 1.0')).toBeInTheDocument();
  });

  it('says only that trading is thin', async () => {
    serve(tradedDays(12, 130));
    render(<ItemFacts regionId={1} typeId={35} sellOrders={freshSells} atStation />);
    expect(
      await screen.findByText('Thin trading: traded on 12 of the last 90 days')
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });
});
