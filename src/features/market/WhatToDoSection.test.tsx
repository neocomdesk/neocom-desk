import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { DEFAULT_TRADE_HUB, COMPARED_HUBS } from '@/market/hubs';
import { LP_STORES_SHOWN, WhatToDoSection } from './WhatToDoSection';

const offers = Array.from({ length: 7 }, (_, i) => [100 + i, 500, 1, 0, 10, [[99, 3]]]);

const market = vi.hoisted(() => ({ hasBuys: true, turnIn: false }));

vi.mock('@/features/loyalty/lpStoreSnapshot', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/loyalty/lpStoreSnapshot')>()),
  loadLpStoreSnapshot: async () => ({
    cached: {
      data: {
        rows: offers.map((offer, i) => ({ corporationId: i + 1, systemIds: [], offers: [offer] })),
      },
    },
  }),
}));
vi.mock('@/sde/loadMarketSde', () => ({
  loadLpCorporations: async () =>
    Array.from({ length: 7 }, (_, i) => ({ id: i + 1, name: `Corp ${i + 1}` })),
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
    jumps: Object.fromEntries(COMPARED_HUBS.map((hub) => [hub.id, null])),
  }),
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

describe('WhatToDoSection', () => {
  it('lists the hubs paying for the item, best first, each linking to its market', () => {
    renderSection();
    const links = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.includes('hub='));
    const best = COMPARED_HUBS[COMPARED_HUBS.length - 1];
    expect(links).toHaveLength(COMPARED_HUBS.length);
    expect(links[0].textContent).toBe(best.systemName);
    expect(links[0].getAttribute('href')).toContain(best.id);
  });

  it('folds the LP store offers behind their reward count, showing every store on request', async () => {
    renderSection();
    await userEvent.click(await screen.findByRole('button', { name: /LP stores.*1 reward/ }));
    const corps = screen.getAllByRole('link', { name: /^Corp \d$/ });
    expect(corps).toHaveLength(LP_STORES_SHOWN);
    expect(corps[0].getAttribute('href')).toBe('/wallet/lp-store/1?offer=100');

    await userEvent.click(screen.getByRole('button', { name: 'Show all 7 stores' }));
    expect(screen.getAllByRole('link', { name: /^Corp \d$/ })).toHaveLength(7);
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
