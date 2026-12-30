import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import type { SkinOffer } from '@/engine/fittings/skinOffers';
import type { SkinOffersRead } from '../skinOfferSources';
import { SkinGrid } from './SkinGrid';

const RIFTER = 587;
const loadSkinOffers = vi.fn<(...args: unknown[]) => Promise<SkinOffersRead>>();

vi.mock('../skinOfferSources', () => ({
  loadSkinOffers: (...args: unknown[]) => loadSkinOffers(...args),
}));
vi.mock('@/features/market/hub', () => ({
  useHubFor: () => ({ hubId: 'jita', hydrated: true }),
}));
vi.mock('@/sde/loadSde', () => ({ loadSkinSwatches: () => Promise.resolve({}) }));

const market: SkinOffer = { kind: 'market', hubId: 'jita', typeId: 100, isk: 45_000_000 };
const contract: SkinOffer = { kind: 'contract', typeId: 101, isk: 50_000_000, days: 30 };
const lp: SkinOffer = {
  kind: 'lp',
  typeId: 100,
  corporationId: 7,
  corpName: 'CONCORD',
  offerId: 9,
  lp: 12_000,
  isk: 10_000_000,
  turnIns: true,
  cost: null,
};
const answer = (offers: SkinOffer[], incomplete = false) =>
  loadSkinOffers.mockResolvedValue({ offers, incomplete });

const grid = (current: number | null) => (
  <MemoryRouter>
    <SkinGrid
      typeId={RIFTER}
      skins={[
        { skinId: 1, name: 'Krusual', materialSetId: 31 },
        { skinId: 2, name: 'Tash-Murkon', materialSetId: 32 },
      ]}
      current={current}
      onPick={() => {}}
      wearing={false}
    />
  </MemoryRouter>
);
const strip = () => screen.findByRole('group', { name: 'Krusual' });

beforeEach(() => {
  loadSkinOffers.mockReset();
});

describe('SkinOfferStrip', () => {
  it('shows nothing and asks for nothing for the default look', () => {
    render(grid(null));
    expect(screen.queryByRole('group')).toBeNull();
    expect(loadSkinOffers).not.toHaveBeenCalled();
  });

  it('names the cheapest way to get the SKIN and opens it on the Market', async () => {
    answer([market]);
    render(grid(31));
    expect(await screen.findByText('45M ISK on the market')).toBeInTheDocument();
    expect(await strip()).toHaveTextContent('Krusual');
    expect(screen.getByRole('link', { name: 'Open: 45M ISK on the market' })).toHaveAttribute(
      'href',
      '/market/browser?type=100&hub=jita'
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('reveals the other ways, each with its own way there', async () => {
    answer([market, contract, lp]);
    render(grid(31));
    const more = await screen.findByRole('button', { name: '+2 more' });
    expect(screen.getAllByRole('link')).toHaveLength(1);
    fireEvent.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByRole('link', { name: 'Open: 50M ISK on contract · 30-day licence' })
    ).toHaveAttribute('href', '/contracts/search/items?items.type=101&items.hideAuctions=1');
    expect(
      screen.getByRole('link', { name: 'Open: 12,000 LP + 10M ISK + items at CONCORD' })
    ).toHaveAttribute('href', '/wallet/lp-store/7?offer=9');
  });

  it('starts afresh for another SKIN, whatever answers late', async () => {
    let late: (read: SkinOffersRead) => void = () => {};
    answer([market, contract]);
    const { rerender } = render(grid(31));
    fireEvent.click(await screen.findByRole('button', { name: '+1 more' }));
    loadSkinOffers.mockReturnValue(new Promise((resolve) => (late = resolve)));
    rerender(grid(32));
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('Checking prices…')).toBeInTheDocument();
    answer([lp, contract]);
    rerender(grid(31));
    expect(await screen.findByRole('button', { name: '+1 more' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
    await act(async () => late({ offers: [market], incomplete: false }));
    expect(screen.getByRole('link')).toHaveAttribute('href', '/wallet/lp-store/7?offer=9');
  });

  it('names the hub when it is not the pilot’s own', async () => {
    answer([{ ...market, hubId: 'amarr' }]);
    render(grid(31));
    expect(await screen.findByText('45M ISK on the market in Amarr')).toBeInTheDocument();
  });

  it('says a SKIN is not for sale only when every source answered', async () => {
    answer([]);
    const { unmount } = render(grid(31));
    expect(await screen.findByText('Not for sale right now')).toBeInTheDocument();
    unmount();

    answer([], true);
    render(grid(31));
    expect(await screen.findByText("Couldn't check prices.")).toBeInTheDocument();
    expect(screen.queryByText('Not for sale right now')).toBeNull();
    answer([market]);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('45M ISK on the market')).toBeInTheDocument();
    expect(await strip()).toHaveFocus();
  });

  it('keeps a price it has while saying another source did not answer', async () => {
    answer([market], true);
    render(grid(31));
    expect(await screen.findByText('45M ISK on the market')).toBeInTheDocument();
    expect(screen.getByText("Some prices couldn't be checked.")).toBeInTheDocument();
  });

  it('says so when the licence list itself does not load', async () => {
    loadSkinOffers.mockRejectedValue(new Error('offline'));
    render(grid(31));
    expect(await screen.findByText("Couldn't check prices.")).toBeInTheDocument();
  });
});
