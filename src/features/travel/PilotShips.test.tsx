import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { KillRecord } from '@/engine/pilotList/killActivity';
import type { LikelyFit } from '@/engine/pilotList/shipUse';
import { openKillmail } from '@/stores/entityInfoNavigator';
import { PilotShips } from './PilotShips';
import type { PilotIndexView } from './usePilotIndex';

vi.mock('@/stores/entityInfoNavigator', async (original) => ({
  ...(await original<object>()),
  openKillmail: vi.fn(),
}));

vi.mock('@/features/character/typeNames', () => ({
  loadTypeNames: () =>
    Promise.resolve(
      new Map([
        [11, 'Gnosis'],
        [12, 'Caracal'],
        [21, 'Capsule'],
        [22, 'Ishtar'],
      ])
    ),
}));

const kill = (victimShipTypeId: number): KillRecord => ({
  timeMs: 1,
  space: 'nullsec',
  systemId: 1,
  victimShipTypeId,
  ownShipTypeId: null,
});

const KILLS = [kill(21), kill(21), kill(21), kill(22)];
const FLOWN = [
  { shipTypeId: 11, kills: 47 },
  { shipTypeId: 12, kills: 36 },
];

function renderShips(kills: KillRecord[] | null, flown: typeof FLOWN | null) {
  return render(
    <MemoryRouter>
      <PilotShips kills={kills} flown={flown} />
    </MemoryRouter>
  );
}

describe('PilotShips', () => {
  it('lists the hulls they fly and the hulls they kill most, side by side', async () => {
    renderShips(KILLS, FLOWN);
    const flies = await screen.findByRole('region', { name: 'Flies on kills' });
    expect(await within(flies).findByText('Gnosis')).toBeTruthy();
    expect(within(flies).getByText('47')).toBeTruthy();
    const killed = screen.getByRole('region', { name: 'Kills most' });
    expect(await within(killed).findByText('Capsule')).toBeTruthy();
    const rows = within(killed).getAllByRole('listitem');
    expect(rows[0].textContent).toContain('Capsule');
    expect(rows[0].textContent).toContain('3');
    expect(rows[1].textContent).toContain('Ishtar');
  });

  it('says where each list comes from', () => {
    renderShips(KILLS, FLOWN);
    expect(screen.getByText('All-time, as zKillboard states them.')).toBeTruthy();
    expect(screen.getByText('From their latest 4 kills on zKillboard.')).toBeTruthy();
  });

  it('drops the flown column while the stats are not in', () => {
    renderShips(KILLS, null);
    expect(screen.queryByRole('region', { name: 'Flies on kills' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Kills most' })).toBeTruthy();
  });

  it('drops the killed column when no kill list came', () => {
    renderShips(null, FLOWN);
    expect(screen.getByRole('region', { name: 'Flies on kills' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Kills most' })).toBeNull();
  });

  it('draws nothing with neither', () => {
    const { container } = renderShips(null, null);
    expect(container.firstChild).toBeNull();
  });

  const indexWith = (fit: LikelyFit | null, missingDays = 0): PilotIndexView => ({
    ships: [{ shipTypeId: 12, kills: 1, losses: 3, fit }],
    weekHours: null,
    from: '2026-06-28',
    through: '2026-12-23',
    missingDays,
  });
  const renderIndex = (index: PilotIndexView | 'loading') =>
    render(
      <MemoryRouter>
        <PilotShips kills={KILLS} flown={FLOWN} index={index} />
      </MemoryRouter>
    );

  it('shows the ships they used lately instead, and opens the loss behind the likely fit', async () => {
    renderIndex(indexWith({ killmailId: 77, alike: 2, of: 3, source: 'own' }, 1));
    const used = await screen.findByRole('region', { name: 'Ships used' });
    expect(await within(used).findByText('Caracal')).toBeTruthy();
    expect(used.textContent).toContain('1 kill');
    expect(used.textContent).toContain('3 lost');
    expect(used.textContent).toContain('2 of 3 losses alike');
    expect(used.textContent).toContain('No data for 1 day in that range.');
    expect(screen.queryByRole('region', { name: 'Flies on kills' })).toBeNull();
    fireEvent.click(within(used).getByRole('button', { name: 'Likely fit' }));
    expect(openKillmail).toHaveBeenCalledWith(77);
  });

  it.each([
    [{ killmailId: 7, alike: 1, of: 4, source: 'own' }, 'Last fit no two of 4 losses alike'],
    [{ killmailId: 7, alike: 1, of: 1, source: 'own' }, 'Last fit from their one loss'],
    [
      { killmailId: 7, alike: 2, of: 3, source: 'corpmates' },
      "Likely fit 2 of 3 corpmates' losses alike, same fights",
    ],
  ] as [LikelyFit, string][])('says what the fit rests on: %o', (fit, text) => {
    renderIndex(indexWith(fit));
    expect(screen.getByRole('region', { name: 'Ships used' }).textContent).toContain(text);
  });

  it('keeps the all-time list up while the index loads, or says it is loading', async () => {
    const { unmount } = renderIndex('loading');
    expect(await screen.findByText('Gnosis')).toBeTruthy();
    unmount();
    render(
      <MemoryRouter>
        <PilotShips kills={null} flown={null} index="loading" />
      </MemoryRouter>
    );
    expect(screen.getAllByText('Loading the ships they use…').length).toBeGreaterThan(0);
  });
});
