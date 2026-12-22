import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '@/db';
import { useRecentMarketItems } from '@/features/market/recentItems';
import { installMarketHarness, renderMarketRoute } from '@/test/marketPage';

vi.mock('@/sde/loadSde', async () => (await import('@/test/marketMocks')).loadSdeMock());
vi.mock('@/sde/loadTypeInfo', async () => (await import('@/test/marketMocks')).loadTypeInfoMock());
vi.mock('@/features/market/PriceHistoryChart', async () =>
  (await import('@/test/marketMocks')).priceHistoryChartMock()
);
vi.mock('virtual:pwa-register/react', async () =>
  (await import('@/test/marketMocks')).pwaRegisterMock()
);
vi.mock('@/sde/loadMarketSde', async () =>
  (await import('@/test/marketMocks')).loadMarketSdeMock()
);

installMarketHarness();

const KEY = 'marketRecentItems';
const stored = async () => (await db.settings.get(KEY))?.value;

describe('Market recently viewed items', () => {
  it('records a deep-linked item without losing the saved list', async () => {
    await db.settings.put({ key: KEY, value: [34] });
    window.history.pushState({}, '', '/market?type=587');
    renderMarketRoute();

    await waitFor(async () => expect(await stored()).toEqual([587, 34]));
  });

  it('records nothing for an unknown item', async () => {
    await db.settings.put({ key: KEY, value: [999999] });
    window.history.pushState({}, '', '/market?type=123456789');
    renderMarketRoute();

    await screen.findByRole('searchbox');
    await waitFor(() => expect(useRecentMarketItems.getState().hydrated).toBe(true));
    expect(await stored()).toEqual([999999]);
    expect(screen.queryByRole('button', { name: 'Clear recent items' })).not.toBeInTheDocument();
  });

  it('lists three, expands, hides while searching and clears', async () => {
    const user = userEvent.setup({ delay: null });
    await db.settings.put({ key: KEY, value: [587, 608, 609, 34] });
    renderMarketRoute();

    const clear = await screen.findByRole('button', { name: 'Clear recent items' });
    const section = screen.getByRole('region', { name: 'Recently viewed' });
    const rows = () => within(section).getAllByRole('listitem').length;
    expect(rows()).toBe(3);
    await user.click(within(section).getByRole('button', { name: 'Show all' }));
    expect(rows()).toBe(4);

    await user.type(screen.getByRole('searchbox'), 'ri');
    expect(clear).not.toBeInTheDocument();
    await user.clear(screen.getByRole('searchbox'));

    await user.click(await screen.findByRole('button', { name: 'Clear recent items' }));
    expect((document.activeElement as HTMLElement).getAttribute('aria-expanded')).toBe('false');
    await waitFor(async () => expect(await stored()).toEqual([]));
  });
});
