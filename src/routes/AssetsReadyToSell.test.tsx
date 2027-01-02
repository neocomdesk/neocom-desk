import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { installAssetsHarness, renderAssetsRoute, JITA } from '@/test/assetsPage';

vi.mock('virtual:pwa-register/react', async () =>
  (await import('@/test/assetsMocks')).pwaRegisterMock()
);
vi.mock('@/sde/loadSde', async () => (await import('@/test/assetsMocks')).loadSdeMock());
vi.mock('@/sde/loadMarketSde', async () => ({
  ...(await import('@/test/assetsMocks')).loadMarketSdeMock(),
  loadMarketTypes: vi.fn(async () => [{ typeId: 34 }, { typeId: 35 }]),
}));
vi.mock('@/features/market/priceVsMedian', () => ({
  DAILY_HISTORY_STALE_MS: 0,
  readPriceVsMedian: vi.fn(async (_region: number, typeId: number) => (typeId === 35 ? 31 : 4)),
}));

installAssetsHarness({ warmApp: true });

describe('Assets Ready to sell', () => {
  it('lists only what trades well above its median, everywhere, and says how much it checked', async () => {
    const user = userEvent.setup({ delay: null });
    renderAssetsRoute();
    await screen.findByText(JITA);

    await user.click(screen.getByRole('button', { name: 'Ready to sell' }));

    expect(await screen.findByText('Pyerite')).toBeInTheDocument();
    expect(screen.queryByText('Tritanium')).not.toBeInTheDocument();
    expect(await screen.findByTestId('assets-ready-status')).toHaveTextContent(
      /Checked \d+ of \d+/
    );

    await user.click(screen.getByRole('button', { name: 'Ready to sell' }));
    expect(await screen.findByText(JITA)).toBeInTheDocument();
  });
});
