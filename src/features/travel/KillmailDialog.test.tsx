import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@/i18n';

const mocks = vi.hoisted(() => ({
  loadKillmailFit: vi.fn(),
  report: vi.fn((): object => ({})),
  prices: vi.fn(async () => new Map([[626, { sellMin: 12_000_000 }]])),
}));

vi.mock('./pilotKillmailFit', () => ({ loadKillmailFit: mocks.loadKillmailFit }));
vi.mock('./useTypeLabel', () => ({ useTypeLabel: () => String }));
vi.mock('./useKillReport', () => ({ useKillReport: () => mocks.report() }));
vi.mock('./KillReport', () => ({
  KillHero: ({ figure }: { figure?: { label: string; value: ReactNode } }) => (
    <>
      <p>Victim</p>
      {figure && (
        <p>
          {figure.label} {figure.value}
        </p>
      )}
    </>
  ),
  KillAttackers: () => null,
  KillItems: () => null,
}));
vi.mock('@/market/prices', () => ({ getHubPrices: mocks.prices }));
vi.mock('@/features/market/marketOpenPrices', () => ({ loadStoredOpenPrices: async () => null }));
vi.mock('@/features/abyssal/mutaplasmidData', () => ({ useMutaplasmidLookup: () => null }));

vi.mock('./KillStory', () => ({ KillStory: () => <p>Around it</p> }));

import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { KillmailDialog } from './KillmailDialog';
import type { KillmailView } from './killmailView';

function show(hullId: number) {
  mocks.loadKillmailFit.mockResolvedValue({
    ok: true,
    detail: { victim: { ship_type_id: hullId } },
    fitting: { shipTypeId: hullId },
    items: [],
  });
  render(<KillmailDialog request={{ killmailId: 7 }} onClose={vi.fn()} onOpenFit={vi.fn()} />);
}

describe('KillmailDialog', () => {
  it('offers to open the fit of a ship', async () => {
    show(626);
    expect(await screen.findByRole('button', { name: 'Open in Fittings' })).toBeInTheDocument();
  });

  it('puts the ISK lost in the header, from one price read', async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    mocks.prices.mockClear();
    mocks.prices.mockImplementationOnce(() =>
      held.then(() => new Map([[626, { sellMin: 12_000_000 }]]))
    );
    show(626);
    expect((await screen.findByText(/ISK lost/)).parentElement).toHaveTextContent('…');
    release();
    expect(await screen.findByText('Lost')).toBeInTheDocument();
    const header = screen.getByText(/ISK lost/).parentElement;
    expect(header).toHaveTextContent('12M');
    expect(screen.getByText('Lost').parentElement).toHaveTextContent('12,000,000');
    expect(mocks.prices).toHaveBeenCalledTimes(1);
  });

  it('leaves ISK lost out when prices fail', async () => {
    mocks.prices.mockRejectedValueOnce(new Error('down'));
    show(627);
    expect(await screen.findByText(/price/i)).toBeInTheDocument();
    expect(screen.queryByText(/ISK lost/)).not.toBeInTheDocument();
  });

  it('offers the battle report for a kill players made', async () => {
    mocks.report.mockReturnValue({ place: { name: 'Tama' } });
    mocks.loadKillmailFit.mockResolvedValue({
      ok: true,
      detail: {
        time: '2026-12-22T21:04:00Z',
        systemId: 30002813,
        victim: { ship_type_id: 626 },
        victimParty: { characterId: 1, corporationId: null, shipTypeId: 626 },
        attackers: [{ characterId: 2 }],
      },
      fitting: null,
      items: [],
    });
    render(
      <MemoryRouter>
        <KillmailDialog request={{ killmailId: 7 }} onClose={vi.fn()} onOpenFit={vi.fn()} />
      </MemoryRouter>
    );
    expect(await screen.findByRole('link', { name: 'Open battle report' })).toHaveAttribute(
      'href',
      '/travel/battles/Tama/2026-12-22-2104'
    );
    mocks.report.mockReturnValue({});
  });

  it('offers no fit for a capsule', async () => {
    show(670);
    expect(await screen.findByText('Victim')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open in Fittings' })).not.toBeInTheDocument();
  });

  it('puts a caller summary in place of the loss cost, with its actions', async () => {
    mocks.loadKillmailFit.mockResolvedValue({
      ok: true,
      detail: { victim: { ship_type_id: 626 } },
      fitting: null,
      items: [],
    });
    render(
      <KillmailDialog
        request={{ killmailId: 7 }}
        summary={<p>Payout</p>}
        actions={<button type="button">File claim</button>}
        onClose={vi.fn()}
        onOpenFit={vi.fn()}
      />
    );
    expect(await screen.findByText('Victim')).toBeInTheDocument();
    expect(screen.getByText('Payout')).toBeInTheDocument();
    expect(screen.queryByText('Lost')).not.toBeInTheDocument();
    expect(screen.queryByText(/ISK lost/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'File claim' })).toBeInTheDocument();
  });

  it('keeps the caller summary when the killmail cannot be read', async () => {
    mocks.loadKillmailFit.mockResolvedValue({ ok: false });
    render(
      <KillmailDialog
        request={{ killmailId: 7 }}
        summary={<p>Payout</p>}
        onClose={vi.fn()}
        onOpenFit={vi.fn()}
      />
    );
    expect(await screen.findByText('Payout')).toBeInTheDocument();
    expect(screen.queryByText('Victim')).not.toBeInTheDocument();
  });

  it('keeps the summary mounted, and focused, when the killmail arrives', async () => {
    let arrive!: (result: unknown) => void;
    mocks.loadKillmailFit.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
    render(
      <KillmailDialog
        request={{ killmailId: 7 }}
        summary={<input aria-label="Amount" />}
        onClose={vi.fn()}
        onOpenFit={vi.fn()}
      />
    );
    const input = screen.getByRole('textbox', { name: 'Amount' });
    input.focus();
    arrive({ ok: true, detail: { victim: { ship_type_id: 626 } }, fitting: null, items: [] });
    expect(await screen.findByText('Victim')).toBeInTheDocument();
    expect(document.activeElement).toBe(input);
    expect(screen.getByRole('textbox', { name: 'Amount' })).toBe(input);
  });

  it('keeps the killmail and the kills near it on separate tabs', async () => {
    mocks.loadKillmailFit.mockResolvedValue({
      ok: true,
      detail: {
        time: '2026-12-24T01:43:00Z',
        systemId: 30002813,
        victim: { ship_type_id: 626 },
        victimParty: { characterId: 1, corporationId: 2, shipTypeId: 626 },
      },
      fitting: { shipTypeId: 626 },
      items: [],
    });
    const onChange = vi.fn();
    const dialog = (view: KillmailView) => (
      <KillmailDialog
        request={{ killmailId: 7 }}
        tabs={{ view, onChange }}
        onClose={vi.fn()}
        onOpenFit={vi.fn()}
      />
    );
    const { rerender } = render(dialog('killmail'));
    expect(await screen.findByText('Victim')).toBeInTheDocument();
    expect(screen.queryByText('Around it')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Kills nearby' }));
    expect(onChange).toHaveBeenCalledWith('nearby');
    rerender(dialog('nearby'));
    expect(screen.getByText('Around it')).toBeInTheDocument();
    expect(screen.queryByText('Victim')).not.toBeInTheDocument();
  });
});
