import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import PublicInfoCorporationTab from './PublicInfoCorporationTab';
import type { PublicCorporationInfo } from './publicInfoData';

const loadStationName = vi.fn();
vi.mock('./stations', () => ({
  loadStationName: (id: number) => loadStationName(id),
}));
const fetchCorporationStats = vi.fn(async (): Promise<unknown> => null);
const readGroupReport = vi.fn(async (): Promise<unknown> => null);
vi.mock('@/features/travel/groupReport', () => ({ readGroupReport: () => readGroupReport() }));
vi.mock('./useEntityName', () => ({
  useEntityName: (id: number | undefined) => (id === 500001 ? 'Caldari State' : null),
}));
vi.mock('@/lib/zkillboard', () => ({
  fetchCorporationStats: () => fetchCorporationStats(),
  corporationZkillUrl: () => '',
}));
vi.mock('./publicInfoData', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./publicInfoData')>()),
  loadPublicAllianceHistory: vi.fn(async () => null),
}));

const HOME_STATION = 60003760;

const CORP = {
  corporation_id: 98000001,
  name: 'Test Corp',
  ticker: 'TEST',
  member_count: 5,
  tax_rate: 0.1,
  tax_rates: { isk: 10 },
  ceo_id: 1,
  creator_id: 1,
  ceoName: 'Boss',
  creatorName: 'Boss',
  date_founded: '2020-01-01T00:00:00Z',
  home_station_id: HOME_STATION,
} as unknown as PublicCorporationInfo;

function renderTab(data: PublicCorporationInfo = CORP) {
  return render(
    <MemoryRouter>
      <PublicInfoCorporationTab data={data} allianceId={null} />
    </MemoryRouter>
  );
}

describe('PublicInfoCorporationTab home station', () => {
  it('links the resolved home station to its Place Info', async () => {
    loadStationName.mockResolvedValue('Jita IV - Moon 4 - Caldari Navy Assembly Plant');
    renderTab();
    expect(
      await screen.findByRole('link', { name: 'Jita IV - Moon 4 - Caldari Navy Assembly Plant' })
    ).toHaveAttribute('href', expect.stringContaining(`info=place-${HOME_STATION}`));
  });

  it('keeps the #id fallback plain while the name is unresolved', async () => {
    loadStationName.mockResolvedValue(null);
    renderTab();
    expect(await screen.findByText(`#${HOME_STATION}`)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: `#${HOME_STATION}` })).toBeNull();
  });
});

describe('PublicInfoCorporationTab faction', () => {
  it('shows the faction a player corporation fights for (Faction Warfare), by name', async () => {
    loadStationName.mockResolvedValue(null);
    renderTab({ ...CORP, faction_id: 500001 });
    expect(await screen.findByText('Faction')).toBeInTheDocument();
    expect(screen.getByText('Caldari State')).toBeInTheDocument();
  });

  it('shows no faction row for a corporation with none', async () => {
    loadStationName.mockResolvedValue(null);
    renderTab();
    await screen.findByText('Founder');
    expect(screen.queryByText('Faction')).toBeNull();
  });
});

describe('PublicInfoCorporationTab recent combat', () => {
  const stats = {
    kills: 10,
    losses: 2,
    iskDestroyed: 1,
    iskLost: 1,
    iskEfficiency: 50,
    soloKills: 0,
    dangerRatio: 50,
    gangRatio: 50,
    topShips: [{ shipTypeId: 587, kills: 5 }],
    memberCount: 5,
  };
  const report = {
    kills: [4, 2],
    losses: [1, 0],
    ships: [[587, 4, 1, null]],
    systems: [],
    hours: new Array<number>(168).fill(0),
  };

  it('leads with the report and folds the rest away', async () => {
    fetchCorporationStats.mockResolvedValue({ kind: 'stats', stats });
    readGroupReport.mockResolvedValue({
      from: '2026-09-24',
      through: '2026-12-22',
      missing: [],
      report,
    });
    renderTab();
    expect(await screen.findByRole('table', { name: 'Ships used' })).toBeInTheDocument();
    expect(screen.getByText('2 in the 30 days before')).toBeInTheDocument();
    expect(screen.queryByText('Founder')).toBeNull();
    const allTime = await screen.findByRole('button', { name: /All time.*10 kills · 2 losses/ });
    expect(allTime).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(allTime);
    const totals = screen.getByRole('table', { name: 'From zKillboard' });
    expect(within(totals).getByText('Solo kills')).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'Danger' })).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByRole('table', { name: 'Ships used most on kills' })).toBeInTheDocument();
    expect(screen.queryByText('10 kills · 2 losses')).toBeNull();
    const about = screen.getByRole('button', { name: /About.*Founded Jan 2020 · 10% tax/ });
    fireEvent.click(about);
    expect(screen.getByText('Founder')).toBeInTheDocument();
  });

  it('opens All time and About when there is no report', async () => {
    fetchCorporationStats.mockResolvedValue({ kind: 'stats', stats });
    readGroupReport.mockResolvedValue(null);
    renderTab();
    expect(
      await screen.findByRole('table', { name: 'Ships used most on kills' })
    ).toBeInTheDocument();
    expect(screen.getByText('Founder')).toBeInTheDocument();
    expect(screen.getByText('No recent combat report.')).toBeInTheDocument();
    expect(screen.queryByText('Recent combat')).toBeNull();
    expect(screen.queryByText('Kills, last 30 days')).toBeNull();
  });

  it('says on the closed row that zKillboard could not be read', async () => {
    fetchCorporationStats.mockResolvedValue({ kind: 'failed', reason: 'network' });
    readGroupReport.mockResolvedValue({
      from: '2026-09-24',
      through: '2026-12-22',
      missing: [],
      report,
    });
    renderTab();
    const allTime = await screen.findByRole('button', { name: /^All time.*zKillboard/ });
    expect(allTime).toHaveAttribute('aria-expanded', 'false');
  });
});
