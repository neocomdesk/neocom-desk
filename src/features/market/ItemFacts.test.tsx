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
  it('chips the price, price war and days of stock', async () => {
    serve(tradedDays(60, 130));
    render(<ItemFacts regionId={1} typeId={34} sellOrders={freshSells} atStation />);
    expect(await screen.findByText('+30%')).toBeInTheDocument();
    expect(screen.getByText('vs 90d')).toBeInTheDocument();
    expect(screen.getByText('3 of 3')).toBeInTheDocument();
    expect(screen.getByText('1.0 day')).toBeInTheDocument();
  });

  it('says only that trading is thin', async () => {
    serve(tradedDays(12, 130));
    render(<ItemFacts regionId={1} typeId={35} sellOrders={freshSells} atStation />);
    expect(await screen.findByText('12 of 90 days')).toBeInTheDocument();
    expect(screen.queryByText('vs 90d')).not.toBeInTheDocument();
    expect(screen.queryByText('Price war')).not.toBeInTheDocument();
  });

  it('holds the row with placeholders while the history loads', () => {
    vi.mocked(loadPriceHistory).mockReturnValue(new Promise(() => {}));
    render(<ItemFacts regionId={1} typeId={36} sellOrders={freshSells} atStation />);
    expect(screen.getAllByText('…')).toHaveLength(2);
  });
});
