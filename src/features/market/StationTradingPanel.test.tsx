import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadHaulingBooks } from './haulingBooks';
import { loadHubFills } from './stationTradingData';
import { StationTradingPanel } from './StationTradingPanel';
import { useStationTradingPref } from './stationTradingPref';

vi.mock('./haulingBooks', () => ({ loadHaulingBooks: vi.fn() }));
vi.mock('./stationTradingData', async (original) => ({
  ...(await original<typeof import('./stationTradingData')>()),
  loadHubFills: vi.fn(),
}));
vi.mock('@/sde/marketTypesById', () => ({ loadMarketTypesById: vi.fn(async () => new Map()) }));

const show = () =>
  render(
    <MemoryRouter>
      <StationTradingPanel />
    </MemoryRouter>
  );

describe('StationTradingPanel', () => {
  beforeEach(() => {
    vi.mocked(loadHubFills).mockResolvedValue(null);
    vi.mocked(loadHaulingBooks).mockResolvedValue(null);
  });

  it('says there are no fill figures when the rollup is missing', async () => {
    show();
    expect(await screen.findByText('market.stationTrading.noFillsTitle')).toBeInTheDocument();
  });

  it('keeps the typed budget on the device', async () => {
    show();
    await userEvent.type(screen.getByRole('textbox', { name: /budget/i }), '5000');
    await waitFor(() => expect(useStationTradingPref.getState().value.budget).toBe(5000));
  });
});
