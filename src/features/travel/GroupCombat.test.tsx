import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { openKillmail } from '@/stores/entityInfoNavigator';
import { GroupCombat } from './GroupCombat';

vi.mock('@/features/character/typeNames', () => ({
  loadTypeNames: async () =>
    new Map([
      [12015, 'Muninn'],
      [22456, 'Sabre'],
    ]),
}));
vi.mock('@/sde/solarSystems', () => ({
  loadSolarSystemsById: async () => new Map([[30002537, { id: 30002537, name: 'Amamake' }]]),
}));
vi.mock('@/stores/entityInfoNavigator', async (original) => ({
  ...(await original<typeof import('@/stores/entityInfoNavigator')>()),
  openKillmail: vi.fn(),
}));

const hours = Array.from({ length: 168 }, (_, i) => (i === 20 ? 3 : 0));

describe('GroupCombat', () => {
  it('shows ships with their common fit, where they fight, and the weekday chart on request', async () => {
    render(
      <MemoryRouter>
        <GroupCombat
          groupId={98000001}
          memberIds={[]}
          read={{
            from: '2026-09-24',
            through: '2026-12-22',
            missing: [],
            report: {
              kills: [1412, 900],
              losses: [80, 95],
              ships: [
                [12015, 300, 40, [555, 31, 40]],
                [22456, 90, 2, null],
              ],
              systems: [[30002537, 220]],
              hours,
            },
          }}
        />
      </MemoryRouter>
    );
    const ships = screen.getByRole('table', { name: 'Ships used' });
    expect(await within(ships).findByText('Muninn')).toBeTruthy();
    expect(within(ships).getAllByRole('button', { name: /alike/ })).toHaveLength(1);
    fireEvent.click(
      within(ships).getByRole('button', {
        name: 'Muninn: open a loss with the common fit, 31 of 40 alike',
      })
    );
    expect(openKillmail).toHaveBeenCalledWith(555);
    const where = screen.getByRole('table', { name: 'Where they fight' });
    expect(await within(where).findByText('Amamake')).toBeTruthy();
    expect(within(where).getByText('220')).toBeTruthy();
    expect(screen.getByText("When they're active")).toBeTruthy();
    expect(screen.queryByText('Theirs')).toBeNull();
    expect(screen.getAllByRole('img')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /^By weekday.*Busiest/ }));
    expect(screen.getAllByRole('img')).toHaveLength(2);
  });
});
