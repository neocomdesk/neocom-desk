import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@/i18n';
import { SkillFarmCheck } from './SkillFarmCheck';

const quote = vi.hoisted(() => ({ plex: null as number | null, injector: null as number | null }));

vi.mock('@/features/overview/widgets/useRosterNames', () => {
  const names = new Map([[1, 'Arden Kessil']]);
  return { useRosterNames: () => names };
});
vi.mock('@/features/character/useExtractionPrices', () => ({
  useExtractionPrices: () => ({
    hubName: 'Jita',
    pricesFailed: false,
    regionId: 10000002,
    loaded: true,
    netById: new Map([[1, quote.injector === null ? null : quote.injector - 400_000_000]]),
    feesById: new Map(),
    injectorSell: quote.injector,
    extractorSell: 400_000_000,
  }),
}));
vi.mock('@/features/character/useSkillFarm', () => {
  const training = new Map([[1, { totalSp: 20_000_000, spPerHour: 2_700, unreadable: false }]]);
  return { useFarmTraining: () => training, useExtractionProfitVsMedian: () => null };
});
vi.mock('@/features/market/plexPrice', () => ({
  usePlexLoad: () => ({ status: 'ready', data: quote.plex }),
}));

describe('SkillFarmCheck', () => {
  beforeEach(() => {
    quote.plex = 5_000_000;
    quote.injector = 700_000_000;
  });

  it('counts the Omega PLEX against the farm and names the break-even price', async () => {
    render(<SkillFarmCheck />);
    expect(await screen.findByText('Farming loses')).toBeInTheDocument();
    expect(screen.getByText('Pays only if PLEX is under')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Edit the PLEX cost of Omega/ })).toHaveTextContent(
      '500'
    );
  });

  it('says why when the PLEX price is missing', async () => {
    quote.plex = null;
    render(<SkillFarmCheck />);
    expect(await screen.findByText("Can't price this farm")).toBeInTheDocument();
    expect(screen.getByText('No PLEX price')).toBeInTheDocument();
  });

  it('says why when the hub has no injector for sale', async () => {
    quote.injector = null;
    render(<SkillFarmCheck />);
    expect(await screen.findByText('No sell orders at Jita')).toBeInTheDocument();
  });
});
