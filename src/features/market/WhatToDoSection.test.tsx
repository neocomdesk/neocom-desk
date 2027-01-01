import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { DEFAULT_TRADE_HUB, COMPARED_HUBS } from '@/market/hubs';
import { LP_REWARDS_SHOWN } from './LpStoreOption';
import { WhatToDoSection } from './WhatToDoSection';

const offers = Array.from({ length: 11 }, (_, i) => [100 + i, 500 + i, 1, 0, 10, [[99, 3]]]);

const market = vi.hoisted(() => ({ hasBuys: true, turnIn: false }));

vi.mock('@/features/loyalty/lpStoreSnapshot', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/loyalty/lpStoreSnapshot')>()),
  loadLpStoreSnapshot: async () => ({
    cached: {
      data: {
        rows: [
          { corporationId: 1, systemIds: [30000001], offers },
          { corporationId: 2, systemIds: [30000002], offers: [offers[0]] },
        ],
      },
    },
  }),
}));
vi.mock('@/sde/loadMarketSde', () => ({
  loadLpCorporations: async () => [
    { id: 1, name: 'Far Corp' },
    { id: 2, name: 'Near Corp' },
  ],
}));
vi.mock('@/sde/loadSde', () => ({
  loadReprocessing: async () => ({
    '99': { portionSize: 100, materials: [{ typeID: 34, quantity: 5 }] },
  }),
}));
vi.mock('@/market/prices', () => ({
  getHubPrices: async () => new Map([[34, { buyMax: 400, sellMin: null }]]),
}));
vi.mock('@/features/character/typeNames', () => ({
  loadTypeNames: async (ids: number[]) => new Map(ids.map((id) => [id, `Product ${id}`])),
}));
vi.mock('@/features/campaigns/useTurnIns', () => ({
  useTurnInOffers: () => ({
    data: {
      offerFor: () =>
        market.turnIn ? { totalPerItem: 60000, systemName: 'Otela', campaignTitle: 'Push' } : null,
    },
  }),
}));
vi.mock('@/features/campaigns/TurnInDetail', () => ({
  TurnInDetailBody: ({ name }: { name: string }) => <p>Hand-in detail for {name}</p>,
}));
vi.mock('./useCompareHubs', () => ({
  useCompareHubs: () => ({
    hubs: Object.fromEntries(
      COMPARED_HUBS.map((hub, i) => [
        hub.id,
        {
          loading: false,
          unreachable: false,
          prices: new Map([
            [99, { sellMin: (i + 1) * 200, buyMax: market.hasBuys ? (i + 1) * 100 : null }],
          ]),
        },
      ])
    ),
    jumps: Object.fromEntries(COMPARED_HUBS.map((hub) => [hub.id, 4])),
  }),
}));
vi.mock('@/features/route/currentSystem', () => ({
  useCurrentSystem: () => ({ systemId: 30000000, loaded: true }),
  useJumpRangeFilter: () => ({
    jumps: new Map([
      [30000001, 9],
      [30000002, 2],
    ]),
  }),
}));
vi.mock('@/features/loyalty/NearestStationLine', () => ({
  NearestStationLine: ({ corporationId }: { corporationId: number }) => (
    <p>Nearest station of {corporationId}</p>
  ),
}));
vi.mock('./UsedInSection', () => ({ UsedInSection: () => null }));

function renderSection(tradable = true) {
  render(
    <MemoryRouter>
      <WhatToDoSection
        typeId={99}
        itemName="Shard"
        hub={DEFAULT_TRADE_HUB}
        tradable={tradable}
        onNavigate={() => undefined}
        replace={false}
      />
    </MemoryRouter>
  );
}

const openSell = () => userEvent.click(screen.getByRole('button', { name: /^Sell/ }));

describe('WhatToDoSection', () => {
  it('starts with Sell closed, its best price already on the row', () => {
    renderSection();
    const row = screen.getByRole('button', { name: /^Sell.*Sell now/ });
    expect(row.getAttribute('aria-expanded')).toBe('false');
  });

  it('lists the hubs paying for the item, best first, each linking to its market', async () => {
    renderSection();
    await openSell();
    const links = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.includes('hub='));
    const best = COMPARED_HUBS[COMPARED_HUBS.length - 1];
    expect(links).toHaveLength(COMPARED_HUBS.length);
    expect(links[0].textContent).toBe(best.systemName);
    expect(links[0].getAttribute('href')).toContain(best.id);
  });

  it('opens on the nearest store and lists only what it offers for the item', async () => {
    renderSection();
    await userEvent.click(await screen.findByRole('button', { name: /LP stores.*11 rewards/ }));
    expect(screen.getByText('Nearest station of 2')).toBeTruthy();
    const reward = screen.getByRole('link', { name: 'Product 500' });
    expect(reward.getAttribute('href')).toBe('/wallet/lp-store/2?offer=100');
    expect(screen.queryByRole('link', { name: 'Product 501' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open this store' }).getAttribute('href')).toBe(
      '/wallet/lp-store/2'
    );
  });

  it('caps a long reward list until asked for the rest', async () => {
    renderSection();
    await userEvent.click(await screen.findByRole('button', { name: /LP stores/ }));
    await userEvent.click(screen.getByRole('combobox', { name: 'Store' }));
    await userEvent.click(screen.getByRole('option', { name: /Far Corp/ }));
    expect(screen.getAllByRole('link', { name: /^Product / })).toHaveLength(LP_REWARDS_SHOWN);
    await userEvent.click(screen.getByRole('button', { name: 'Show all 11' }));
    expect(screen.getAllByRole('link', { name: /^Product / })).toHaveLength(11);
  });

  it('links each hub jump count to Route Safety', async () => {
    renderSection();
    await openSell();
    const links = screen.getAllByRole('link', { name: /jump/ });
    expect(links).toHaveLength(COMPARED_HUBS.length);
    expect(links.every((link) => link.getAttribute('href')?.startsWith('/travel'))).toBe(true);
  });

  it('falls back to a sell order when no hub is buying', () => {
    market.hasBuys = false;
    renderSection();
    expect(screen.getByRole('button', { name: /Sell order .* · / })).toBeTruthy();
    market.hasBuys = true;
  });

  it('values the yield per unit and offers one batch to Appraisal', async () => {
    renderSection();
    await userEvent.click(await screen.findByRole('button', { name: /Reprocess.*Up to 20/ }));
    const link = screen.getByRole('link', { name: 'Compare value in Appraisal' });
    expect(link.getAttribute('href')).toBe('/market/appraisal');
  });

  it('shows the hand-in itself, destination and all, inside the Turn in option', async () => {
    market.turnIn = true;
    renderSection();
    await userEvent.click(screen.getByRole('button', { name: /Turn in.*60K.*Otela/ }));
    expect(screen.getByText('Hand-in detail for Shard')).toBeTruthy();
    market.turnIn = false;
  });
});
