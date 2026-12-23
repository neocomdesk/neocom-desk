import { beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import '@/i18n';
import { shiftUtcDate, utcDay } from '@/engine/localDay';
import type { WalletJournalEntry } from '@/esi/endpoints';
import { loadAllCharactersJournals } from '@/features/character/walletJournalAll';
import { CashFlowPanel } from './CashFlowPanel';
import { useWalletRange } from './walletRange';

vi.mock('@/features/character/walletJournalAll', () => ({
  loadAllCharactersJournals: vi.fn(),
}));
vi.mock('@/features/character/IskFlowChartBars', () => ({
  default: ({
    days,
    onSelectDay,
  }: {
    days: { day: string }[];
    onSelectDay: (day: string) => void;
  }) => (
    <button
      data-testid="bars"
      data-count={days.length}
      onClick={() => onSelectDay(days[days.length - 1]!.day)}
    />
  ),
}));

function Where() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}

const today = utcDay(Date.now());
let id = 0;
const line = (daysAgo: number, amount: number): WalletJournalEntry => ({
  id: ++id,
  date: `${shiftUtcDate(today, -daysAgo)}T12:00:00Z`,
  ref_type: 'bounty_prize',
  description: '',
  amount,
  balance: 0,
});

function load(journal: WalletJournalEntry[], truncated = false) {
  vi.mocked(loadAllCharactersJournals).mockResolvedValue({
    loaded: [
      {
        characterId: 1,
        name: 'Ava',
        journal,
        transactions: [],
        truncated,
        fillsTruncated: false,
        fetchedAt: new Date(),
      },
    ],
    skipped: [],
    typeNames: new Map(),
  });
}

const renderPanel = () =>
  render(
    <MemoryRouter>
      <CashFlowPanel characters={[{ characterId: 1, name: 'Ava' }]} />
      <Where />
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
  void useWalletRange.getState().setValue('30');
});

describe('CashFlowPanel', () => {
  it('shows earned, spent and net for 30 days, with no unit after the figures', async () => {
    load([line(0, 1000), line(3, -250), line(40, 500), line(55, 800)]);
    renderPanel();
    expect(await screen.findByText('1,000')).toBeInTheDocument();
    expect(screen.getByText('250')).toBeInTheDocument();
    expect(screen.getByText(/\+750/)).toBeInTheDocument();
    expect(await screen.findByTestId('bars')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open Journal' })).not.toBeInTheDocument();
  });

  it('compares with the 30 days before when the history reaches that far', async () => {
    load([line(0, 1500), line(40, 1000), line(59, 0)]);
    renderPanel();
    expect(
      await screen.findByText(/Earned: \+50% vs the 30 days before \(1,000\)/)
    ).toBeInTheDocument();
  });

  it('narrows to 7 days', async () => {
    load([line(0, 1000), line(10, 4000)]);
    renderPanel();
    expect(await screen.findByText('5,000')).toBeInTheDocument();
    act(() => void useWalletRange.getState().setValue('7'));
    expect(await screen.findByText('1,000')).toBeInTheDocument();
    expect(screen.queryByText('5,000')).not.toBeInTheDocument();
  });

  it('draws a year as one bar per week, and a week opens the Journal on its seven days', async () => {
    load([line(0, 1000), line(300, 4000)]);
    act(() => void useWalletRange.getState().setValue('365'));
    renderPanel();
    expect(await screen.findByText('5,000')).toBeInTheDocument();
    const bars = await screen.findByTestId('bars');
    expect(bars).toHaveAttribute('data-count', '53');
    expect(screen.getByText('Click a week to open it in the Journal')).toBeInTheDocument();
    await userEvent.click(bars);
    const { search } = new URL(screen.getByRole('status').textContent!, 'https://example.test');
    expect([...new URLSearchParams(search).values()]).toEqual([shiftUtcDate(today, -6), today]);
  });

  it('says when the history starts inside the period', async () => {
    load([line(5, 100)]);
    renderPanel();
    expect(await screen.findByText(/Journal history starts/)).toBeInTheDocument();
  });

  it('says what shows here instead of an empty chart when the journals hold no entries', async () => {
    load([]);
    renderPanel();
    expect(await screen.findByText('No journal entries')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'ISK flow' })).toBeInTheDocument();
    expect(screen.queryByTestId('bars')).not.toBeInTheDocument();
    expect(screen.queryByText('Earned')).not.toBeInTheDocument();
  });

  it('keeps the chart when the only entries are older than the range', async () => {
    load([line(200, 100)]);
    renderPanel();
    expect(await screen.findByTestId('bars')).toBeInTheDocument();
    expect(screen.queryByText('No journal entries')).not.toBeInTheDocument();
  });

  it('draws nothing when no Character journal loaded', async () => {
    vi.mocked(loadAllCharactersJournals).mockResolvedValue({
      loaded: [],
      skipped: [],
      typeNames: new Map(),
    });
    renderPanel();
    await waitFor(() => expect(loadAllCharactersJournals).toHaveResolved());
    expect(screen.queryByRole('heading', { name: 'ISK flow' })).not.toBeInTheDocument();
  });

  it('keeps the panel with a Retry when the journals load fails', async () => {
    vi.mocked(loadAllCharactersJournals).mockRejectedValueOnce(new Error('down'));
    renderPanel();
    expect(await screen.findByRole('heading', { name: 'ISK flow' })).toBeInTheDocument();
    load([line(0, 1000)]);
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('1,000')).toBeInTheDocument();
  });

  it('names the Characters when every journal was skipped', async () => {
    vi.mocked(loadAllCharactersJournals).mockResolvedValue({
      loaded: [],
      skipped: [{ characterId: 1, name: 'Ava' }],
      typeNames: new Map(),
    });
    renderPanel();
    expect(await screen.findByText('No journal could be read')).toBeInTheDocument();
    expect(screen.getByText(/Left out: Ava/)).toBeInTheDocument();
  });
});
