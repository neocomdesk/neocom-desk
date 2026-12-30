import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { DEFAULT_TRADE_HUB, COMPARED_HUBS } from '@/market/hubs';
import { LP_PRODUCTS_SHOWN, WhatToDoSection } from './WhatToDoSection';

const offers = Array.from({ length: LP_PRODUCTS_SHOWN + 1 }, (_, i) => [
  100 + i,
  500 + i,
  1,
  0,
  10,
  [[99, 3]],
]);

const market = vi.hoisted(() => ({ hasBuys: true }));

vi.mock('@/features/loyalty/lpStoreSnapshot', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/loyalty/lpStoreSnapshot')>()),
  loadLpStoreSnapshot: async () => ({
    cached: { data: { rows: [{ corporationId: 7, systemIds: [], offers }] } },
  }),
}));
vi.mock('@/sde/loadMarketSde', () => ({
  loadLpCorporations: async () => [{ id: 7, name: 'Sisters of EVE' }],
}));
vi.mock('@/sde/loadSde', () => ({
  loadReprocessing: async () => ({
    '99': { portionSize: 100, materials: [{ typeID: 34, quantity: 5 }] },
  }),
}));
vi.mock('@/features/character/typeNames', () => ({
  loadTypeNames: async (ids: number[]) => new Map(ids.map((id) => [id, `Product ${id}`])),
}));
vi.mock('@/features/campaigns/useTurnIns', () => ({ useTurnInOffers: () => ({ data: null }) }));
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

  it('links the LP store offers that take the item, showing the rest on request', async () => {
    renderSection();
    const corps = await screen.findAllByRole('link', { name: 'Sisters of EVE' });
    expect(corps).toHaveLength(LP_PRODUCTS_SHOWN);
    expect(corps[0].getAttribute('href')).toBe('/wallet/lp-store/7?offer=100');

    await userEvent.click(
      screen.getByRole('button', { name: `Show all ${LP_PRODUCTS_SHOWN + 1}` })
    );
    expect(screen.getAllByRole('link', { name: 'Sisters of EVE' })).toHaveLength(
      LP_PRODUCTS_SHOWN + 1
    );
  });

  it('falls back to a sell order when no hub is buying', () => {
    market.hasBuys = false;
    renderSection();
    expect(screen.getByText('Sell order')).toBeTruthy();
    market.hasBuys = true;
  });

  it('offers one batch to Appraisal when the item reprocesses', async () => {
    renderSection();
    const link = await screen.findByRole('link', { name: 'Compare value in Appraisal' });
    expect(link.getAttribute('href')).toBe('/market/appraisal');
  });
});
