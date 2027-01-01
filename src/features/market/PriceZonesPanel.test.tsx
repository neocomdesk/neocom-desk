import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import {
  characterEventPrefs,
  isEventEnabledFor,
  useNotificationPreferences,
} from '@/features/notifications/preferences';
import { resetHubStores } from '@/test/hubStores';
import { PriceZonesPanel } from './PriceZonesPanel';

const reading = (state: 'low' | 'high', pct: number) => ({
  state,
  price: 100 + pct,
  pct,
  low: 70,
  high: 130,
});

const item = (typeId: number, name: string, over: object) => ({
  typeId,
  name,
  pinned: false,
  held: 0,
  reading: null,
  ...over,
});

const result = vi.hoisted(() => ({ unread: 0, items: null as null | object[] }));

vi.mock('./priceZonesData', () => ({
  loadPriceZoneItems: async () => ({
    items: result.items ?? [
      item(1, 'Pinned low', { pinned: true, reading: reading('low', -30) }),
      item(2, 'Held low', { held: 3, reading: reading('low', -30) }),
      item(3, 'Held high', { held: 6, reading: reading('high', 30) }),
      item(4, 'Quiet', { pinned: true }),
    ],
    total: 4,
    checked: 4,
    pinnedCount: 2,
    assetsRead: true,
    unread: result.unread,
    fetchedAt: 0,
    regionName: 'The Forge',
  }),
}));
vi.mock('@/features/assets/stockCostBasis', () => ({
  loadStockCostBases: async () => new Map(),
}));

function open() {
  resetHubStores();
  render(
    <MemoryRouter>
      <PriceZonesPanel characterId={1} />
    </MemoryRouter>
  );
}

describe('PriceZonesPanel', () => {
  it('lists pinned items that are low and held items that are high', async () => {
    open();
    const low = await screen.findByRole('table', { name: 'Low against recent prices' });
    expect(within(low).getByText('Pinned low')).toBeInTheDocument();
    expect(within(low).queryByText('Held low')).not.toBeInTheDocument();
    const high = screen.getByRole('table', { name: 'High against recent prices' });
    expect(within(high).getByText('Held high')).toBeInTheDocument();
    expect(
      screen.getByText(/4 items checked · 1 with nothing to act on · 1 without enough/)
    ).toBeInTheDocument();
  });

  it('leaves an unknown cost and gain blank', async () => {
    open();
    const high = await screen.findByRole('table', { name: 'High against recent prices' });
    const row = within(high).getByText('Held high').closest('tr')!;
    const cells = within(row).getAllByRole('cell');
    expect(cells[4]).toHaveTextContent(/^$/);
    expect(cells[5]).toHaveTextContent(/^$/);
  });

  it('does not say nothing is high when reads failed', async () => {
    Object.assign(result, { unread: 2, items: [] });
    open();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText(/Nothing you hold/)).not.toBeInTheDocument();
    Object.assign(result, { unread: 0, items: null });
  });

  it('keeps the alert off until it is ticked', async () => {
    open();
    const box = await screen.findByRole('checkbox', {
      name: 'Alert me when an item enters a zone',
    });
    expect(box).not.toBeChecked();
    await userEvent.click(box);
    const events = characterEventPrefs(useNotificationPreferences.getState().value, 1);
    expect(isEventEnabledFor(events, 'priceZoneEntered', 'feed')).toBe(true);
  });
});
